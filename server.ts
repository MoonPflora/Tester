import "dotenv/config";
import http from "http";
import express from "express";
import fs from "fs";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import type {
  AIStepAnalysis,
  HomeworkSubmission,
  Lesson,
  LessonQuestion,
  PeerHomework,
  QuestionAttempt,
  Room,
  RoomDetailsPayload,
  UserProfile,
} from "./src/types.ts";

const PORT = 3000;
const DATA_DIR = path.resolve(process.cwd(), ".data");
const DB_FILE = path.join(DATA_DIR, "classroom-db.json");

interface StoredUserRecord {
  id: string;
  studentId: string;
  name: string;
  email: string;
  avatarInitials: string;
  photoUrl?: string;
  onboardingCompleted: boolean;
  createdAt: number;
  updatedAt: number;
}

interface DatabaseState {
  users: Record<string, StoredUserRecord>;
  rooms: Record<string, Room>;
  lessons: Record<string, Lesson>;
  attempts: Record<string, QuestionAttempt>;
  homeworks: Record<string, PeerHomework>;
  submissions: Record<string, HomeworkSubmission>;
}

function loadDatabase(): DatabaseState {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, "utf-8");
      const parsed = JSON.parse(raw) as Partial<DatabaseState>;
      return {
        users: parsed.users ?? {},
        rooms: parsed.rooms ?? {},
        lessons: parsed.lessons ?? {},
        attempts: parsed.attempts ?? {},
        homeworks: parsed.homeworks ?? {},
        submissions: parsed.submissions ?? {},
      };
    }
  } catch (err) {
    console.error("Failed to load database file, starting fresh:", err);
  }
  return {
    users: {},
    rooms: {},
    lessons: {},
    attempts: {},
    homeworks: {},
    submissions: {},
  };
}

let db: DatabaseState = loadDatabase();

function saveDatabase(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), "utf-8");
  } catch (err) {
    console.error("Failed to persist database:", err);
  }
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

function normalizeRoomId(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 24);
}

function getRoomPayload(
  roomId: string,
  viewerUserId?: string,
  forcedRole?: string
): RoomDetailsPayload | null {
  const room = db.rooms[roomId];
  if (!room) return null;

  const isTeacherViewer =
    forcedRole === "student"
      ? false
      : !viewerUserId || room.teacherId === viewerUserId;
  const lessons = Object.values(db.lessons)
    .filter((l) => {
      if (l.roomId !== roomId) return false;
      if (!isTeacherViewer && l.status === "draft") return false;
      return true;
    })
    .sort((a, b) => b.createdAt - a.createdAt);

  const attempts = Object.values(db.attempts)
    .filter((a) => a.roomId === roomId)
    .sort((a, b) => a.answeredAt - b.answeredAt);

  const homeworks = Object.values(db.homeworks)
    .filter((h) => h.roomId === roomId)
    .sort((a, b) => b.createdAt - a.createdAt);

  const submissions = Object.values(db.submissions)
    .filter((s) => s.roomId === roomId)
    .sort((a, b) => b.submittedAt - a.submittedAt);

  return { room, lessons, attempts, homeworks, submissions };
}

function getFirebaseApiKey(): string {
  try {
    const cfgPath = path.resolve(process.cwd(), "firebase-applet-config.json");
    if (fs.existsSync(cfgPath)) {
      const raw = fs.readFileSync(cfgPath, "utf-8");
      const parsed = JSON.parse(raw) as { apiKey?: string };
      if (parsed.apiKey) return parsed.apiKey;
    }
  } catch {
    // ignore read failure
  }
  return process.env.FIREBASE_API_KEY || "";
}

function computeAvatarInitials(name: string, fallback = "U"): string {
  const cleanName = name.trim();
  if (!cleanName) return fallback;
  return (
    cleanName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || "")
      .join("") || fallback
  );
}

function computeStudentId(uid: string): string {
  let hash = 0;
  for (let i = 0; i < uid.length; i += 1) {
    hash = (hash * 31 + uid.charCodeAt(i)) >>> 0;
  }
  const num = 1000 + (hash % 9000);
  return `STU-${num}`;
}

function toUserProfile(record: StoredUserRecord): UserProfile {
  return {
    id: record.id,
    studentId: record.studentId,
    name: record.name,
    email: record.email,
    avatarInitials: record.avatarInitials,
    photoUrl: record.photoUrl,
    onboardingCompleted: record.onboardingCompleted,
  };
}

interface VerifiedFirebaseIdentity {
  uid: string;
  email: string;
  displayName: string;
  photoUrl?: string;
}

async function verifyFirebaseBearer(
  req: express.Request
): Promise<VerifiedFirebaseIdentity> {
  const authHeader = String(req.headers.authorization || "");
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const idToken = match?.[1]?.trim();
  if (!idToken) {
    throw new Error("UNAUTHENTICATED");
  }

  const apiKey = getFirebaseApiKey();
  if (!apiKey) {
    throw new Error("FIREBASE_CONFIG_MISSING");
  }

  const resp = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(
      apiKey
    )}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
    }
  );

  if (!resp.ok) {
    throw new Error("INVALID_TOKEN");
  }

  const data = (await resp.json()) as {
    users?: Array<{
      localId?: string;
      email?: string;
      displayName?: string;
      photoUrl?: string;
    }>;
  };
  const account = data.users?.[0];
  if (!account?.localId || !account?.email) {
    throw new Error("INVALID_TOKEN");
  }

  return {
    uid: account.localId,
    email: account.email.trim().toLowerCase(),
    displayName: String(account.displayName || "").trim(),
    photoUrl: account.photoUrl ? String(account.photoUrl) : undefined,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "1mb" }));

  // Health check
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  // Downloadable Class+ Technical Specification (.txt)
  app.get("/api/spec.txt", (_req, res) => {
    const specPath = path.resolve(
      process.cwd(),
      "docs/ClassPlus_Technical_Specification.txt"
    );
    if (!fs.existsSync(specPath)) {
      res.status(404).send("Specification file not found.");
      return;
    }
    res.download(specPath, "ClassPlus_Technical_Specification.txt");
  });

  // Google OAuth session sync (creates first-time user with onboardingCompleted: false)
  app.post("/api/auth/session", async (req, res) => {
    try {
      const identity = await verifyFirebaseBearer(req);
      const now = Date.now();
      let record = db.users[identity.uid];
      let isFirstTime = false;

      if (!record) {
        isFirstTime = true;
        const initialName = identity.displayName || "";
        record = {
          id: identity.uid,
          studentId: computeStudentId(identity.uid),
          name: initialName,
          email: identity.email,
          avatarInitials: computeAvatarInitials(
            initialName || identity.email.split("@")[0] || "U"
          ),
          photoUrl: identity.photoUrl,
          onboardingCompleted: false,
          createdAt: now,
          updatedAt: now,
        };
        db.users[identity.uid] = record;
        saveDatabase();
      } else {
        let changed = false;
        if (identity.email && record.email !== identity.email) {
          record.email = identity.email;
          changed = true;
        }
        if (identity.photoUrl && record.photoUrl !== identity.photoUrl) {
          record.photoUrl = identity.photoUrl;
          changed = true;
        }
        if (changed) {
          record.updatedAt = now;
          saveDatabase();
        }
        isFirstTime = !record.onboardingCompleted;
      }

      res.json({
        profile: toUserProfile(record),
        isFirstTime,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg === "FIREBASE_CONFIG_MISSING") {
        res.status(500).json({ error: "ڕێکخستنی گووگڵ لە سێرڤەر نەدۆزرایەوە." });
        return;
      }
      res.status(401).json({
        error: "دانیشتنی گووگڵ پشتڕاست نەکرایەوە. تکایە دووبارە بچۆ ژوورەوە.",
      });
    }
  });

  // Update user's full name (both first-time onboarding & in-app name changes)
  app.patch("/api/auth/profile", async (req, res) => {
    try {
      const identity = await verifyFirebaseBearer(req);
      const rawName = String(req.body?.fullName ?? "").replace(/\s+/g, " ").trim();

      if (rawName.length < 2 || rawName.length > 80) {
        res.status(400).json({
          error: "ناوی تەواو دەبێت لە نێوان ٢ بۆ ٨٠ پیت بێت.",
        });
        return;
      }

      const now = Date.now();
      let record = db.users[identity.uid];
      if (!record) {
        record = {
          id: identity.uid,
          studentId: computeStudentId(identity.uid),
          name: rawName,
          email: identity.email,
          avatarInitials: computeAvatarInitials(rawName),
          photoUrl: identity.photoUrl,
          onboardingCompleted: true,
          createdAt: now,
          updatedAt: now,
        };
        db.users[identity.uid] = record;
      } else {
        record.name = rawName;
        record.avatarInitials = computeAvatarInitials(rawName);
        record.onboardingCompleted = true;
        record.updatedAt = now;
        if (identity.photoUrl) {
          record.photoUrl = identity.photoUrl;
        }
      }

      // Propagate updated full name across all existing rooms, lessons, attempts, homeworks, submissions
      const ownedRoomIds = new Set<string>();
      for (const room of Object.values(db.rooms)) {
        if (room.teacherId === identity.uid) {
          room.teacherName = rawName;
          ownedRoomIds.add(room.id);
        }
        for (const member of room.members) {
          if (member.userId === identity.uid) {
            member.name = rawName;
          }
        }
      }
      for (const lesson of Object.values(db.lessons)) {
        if (ownedRoomIds.has(lesson.roomId)) {
          lesson.createdBy = rawName;
        }
      }
      for (const attempt of Object.values(db.attempts)) {
        if (attempt.studentUserId === identity.uid) {
          attempt.studentName = rawName;
        }
      }
      for (const hw of Object.values(db.homeworks)) {
        if (ownedRoomIds.has(hw.roomId)) {
          hw.createdByName = rawName;
        }
      }
      for (const sub of Object.values(db.submissions)) {
        if (sub.studentUserId === identity.uid) {
          sub.studentName = rawName;
        }
        if (sub.teacherReview && ownedRoomIds.has(sub.roomId)) {
          sub.teacherReview.teacherName = rawName;
        }
      }

      saveDatabase();
      res.json({ profile: toUserProfile(record) });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg === "FIREBASE_CONFIG_MISSING") {
        res.status(500).json({ error: "ڕێکخستنی گووگڵ لە سێرڤەر نەدۆزرایەوە." });
        return;
      }
      res.status(401).json({
        error: "دانیشتنی گووگڵ پشتڕاست نەکرایەوە. تکایە دووبارە بچۆ ژوورەوە.",
      });
    }
  });

  // List rooms a user created or joined
  app.get("/api/rooms", (req, res) => {
    const userId = String(req.query.userId || "").trim();
    if (!userId) {
      res.status(400).json({ error: "ناسنامەی بەکارهێنەر پێویستە." });
      return;
    }
    const userRooms = Object.values(db.rooms)
      .filter(
        (room) =>
          room.teacherId === userId ||
          room.members.some((m) => m.userId === userId)
      )
      .sort((a, b) => b.createdAt - a.createdAt);

    res.json({ rooms: userRooms });
  });

  // Create a room as Teacher
  app.post("/api/rooms", (req, res) => {
    const {
      roomId: rawRoomId,
      subject,
      title,
      teacherId,
      teacherName,
      teacherEmail,
      teacherStudentId,
    } = req.body ?? {};

    const cleanSubject = String(subject || "").trim().slice(0, 60);
    const normalizedId = normalizeRoomId(String(rawRoomId || ""));

    if (!cleanSubject) {
      res.status(400).json({ error: "تکایە بابەتێک هەڵبژێرە یان بنووسە." });
      return;
    }
    if (!normalizedId || normalizedId.length < 3) {
      res.status(400).json({
        error: "کۆدی پۆل دەبێت لانیکەم ٣ پیت یان ژمارە بێت (پیتی ئینگلیزی، ژمارە، هێڵ).",
      });
      return;
    }
    if (!teacherId || !teacherName || !teacherEmail) {
      res.status(400).json({ error: "پڕۆفایلی گووگڵی چووەتەژوورەوە پێویستە." });
      return;
    }
    if (db.rooms[normalizedId]) {
      res.status(409).json({
        error: `کۆدی پۆل "${normalizedId}" پێشتر بەکارهاتووە. کۆدێکی تر هەڵبژێرە.`,
      });
      return;
    }

    const now = Date.now();
    const room: Room = {
      id: normalizedId,
      subject: cleanSubject,
      title: String(title || `پۆلی ${cleanSubject}`).trim().slice(0, 80),
      teacherId: String(teacherId),
      teacherName: String(teacherName),
      teacherEmail: String(teacherEmail),
      createdAt: now,
      members: [
        {
          userId: String(teacherId),
          studentId: String(teacherStudentId || "TCH-0001"),
          name: String(teacherName),
          email: String(teacherEmail),
          role: "teacher",
          joinedAt: now,
        },
      ],
    };

    db.rooms[normalizedId] = room;
    saveDatabase();
    res.status(201).json({ room });
  });

  // Join an existing room with code or link
  app.post("/api/rooms/join", (req, res) => {
    const { roomId: rawRoomId, user } = req.body ?? {};
    const normalizedId = normalizeRoomId(String(rawRoomId || ""));
    if (!normalizedId) {
      res.status(400).json({ error: "تکایە کۆدێکی دروستی پۆل بنووسە." });
      return;
    }
    const room = db.rooms[normalizedId];
    if (!room) {
      res.status(404).json({
        error: `پۆلی "${normalizedId}" نەدۆزرایەوە. کۆدەکە یان بەستەرەکە بپشکنەوە.`,
      });
      return;
    }
    if (!user?.id || !user?.name || !user?.email || !user?.studentId) {
      res.status(400).json({ error: "چوونەژوورەوە بە هەژماری گووگڵ پێویستە." });
      return;
    }

    const existingStudent = room.members.find(
      (m) => m.userId === user.id && m.role === "student"
    );
    if (!existingStudent) {
      room.members.push({
        userId: String(user.id),
        studentId: String(user.studentId),
        name: String(user.name),
        email: String(user.email),
        role: "student",
        joinedAt: Date.now(),
      });
      saveDatabase();
    }

    const payload = getRoomPayload(normalizedId, String(user.id), "student");
    res.json(payload);
  });

  // Fetch complete room data
  app.get("/api/rooms/:roomId", (req, res) => {
    const normalizedId = normalizeRoomId(req.params.roomId);
    const viewerUserId = req.query.userId ? String(req.query.userId) : undefined;
    const forcedRole = req.query.as ? String(req.query.as) : undefined;
    const payload = getRoomPayload(normalizedId, viewerUserId, forcedRole);
    if (!payload) {
      res.status(404).json({ error: "پۆل نەدۆزرایەوە." });
      return;
    }
    res.json(payload);
  });

  type GeneratedQuestionRaw = {
    prompt: string;
    options: string[];
    correctIndex: number;
    difficultyLevel: number;
    difficultyLabel: string;
    timeLimitSeconds: number;
    solutionSteps?: Array<{
      stepNumber: number;
      title: string;
      explanation: string;
    }>;
  };

  type GeneratedLessonPayload = {
    title: string;
    overview: string;
    keyConcepts: string[];
    questions: GeneratedQuestionRaw[];
  };

  function normalizeFiveQuestions(
    rawQuestions: GeneratedQuestionRaw[]
  ): LessonQuestion[] {
    const defaultLabels = ["بنەڕەتی", "سەرەکی", "جێبەجێکراو", "ئاڵۆز", "شارەزا"];
    const minFloor = [30, 45, 70, 105, 145];
    let prevTimer = 25;

    return rawQuestions.slice(0, 5).map((q, idx) => {
      const cleanOpts = (q.options || [])
        .map((o) => String(o).trim())
        .filter(Boolean)
        .slice(0, 4);
      if (cleanOpts.length < 4) {
        throw new Error(
          `زیرەکی دەستکرد هەڵبژاردەی ناتەواوی بۆ پرسیاری ${idx + 1} ناردەوە. تکایە دووبارە هەوڵ بدەوە.`
        );
      }
      const safeCorrect =
        Number.isInteger(q.correctIndex) &&
        q.correctIndex >= 0 &&
        q.correctIndex < 4
          ? q.correctIndex
          : 0;

      let timer = Math.round(Number(q.timeLimitSeconds) || minFloor[idx]);
      timer = Math.max(30, Math.min(180, timer));
      if (idx === 0) {
        timer = Math.max(30, Math.min(45, timer));
      } else {
        timer = Math.max(prevTimer + 15, timer);
        timer = Math.min(180, timer);
      }
      prevTimer = timer;

      const cleanSteps = Array.isArray(q.solutionSteps)
        ? q.solutionSteps.slice(0, 5).map((s, sIdx) => ({
            stepNumber: Number(s.stepNumber) || sIdx + 1,
            title: String(s.title || `هەنگاوی ${sIdx + 1}`).trim(),
            explanation: String(s.explanation || "").trim(),
          }))
        : undefined;

      return {
        index: idx,
        prompt: String(q.prompt || "").trim(),
        options: cleanOpts,
        correctIndex: safeCorrect,
        difficultyLevel: (idx + 1) as 1 | 2 | 3 | 4 | 5,
        difficultyLabel: String(q.difficultyLabel || defaultLabels[idx]).trim(),
        timeLimitSeconds: timer,
        solutionSteps: cleanSteps,
      };
    });
  }

  async function generateFullLessonFromAI(
    subject: string,
    topic: string,
    instruction?: string
  ): Promise<GeneratedLessonPayload> {
    const ai = getAiClient();
    const extraNote = instruction?.trim()
      ? `\nداواکاری تایبەتی مامۆستا: "${instruction.trim()}"`
      : "";

    const prompt = `وانەیەکی کورت و ڕێکخراو و تاقیکردنەوەیەکی ٥ پرسیاری هەڵبژاردە دروست بکە بۆ پۆلی "${subject}" لەسەر بابەتی: "${topic}".${extraNote}

زمان (زۆر گرنگ): هەموو ناوەڕۆکی وانەکە بەتەواوی بە زمانی کوردی سۆرانی (ئەلفوبێی ئارامی/کوردی: ئ، ب، پ، ت، ج، چ، ح، خ، د، ر، ڕ، ز، ژ، س، ش، ع، غ، ف، ڤ، ق، ک، گ، ل، ڵ، م، ن، هـ، ە، و، ۆ، ی، ێ) بنووسە — واتە title، overview، keyConcepts، prompt، هەر ٤ هەڵبژاردەکە (options)، difficultyLabel، و هەموو هەنگاوەکانی شیکار (solutionSteps) دەبێت بە کوردی سۆرانی پاراو و زانستی بن.

مەرجەکان:
1. پوختەیەکی ڕوونی وانەکە (٢ بۆ ٣ بڕگەی پوخت) و ٣ بۆ ٤ چەمکی سەرەکی (keyConcepts) بنووسە بۆ ئەوەی قوتابییان پێش دەستپێکردنی پرسیارە کاتدارەکان فێری بنەماکان ببن.
2. بە تەواوی ٥ پرسیاری هەڵبژاردە دروست بکە کە قورسییان پلە بە پلە زیاد بکات لە پرسیاری ١ بۆ پرسیاری ٥:
   - پرسیاری ١ (difficultyLevel 1, difficultyLabel: "بنەڕەتی"): بیرهێنانەوە یان پشکنینی سەرەتایی. کاتی گونجاو: ~30 چرکە (کەمترین 30).
   - پرسیاری ٢ (difficultyLevel 2, difficultyLabel: "سەرەکی"): جێبەجێکردنی چەمک. کاتی گونجاو: 45-65 چرکە.
   - پرسیاری ٣ (difficultyLevel 3, difficultyLabel: "جێبەجێکراو"): شیکردنەوە و لۆژیکی فرەهەنگاو. کاتی گونجاو: 75-100 چرکە.
   - پرسیاری ٤ (difficultyLevel 4, difficultyLabel: "ئاڵۆز"): تێگەیشتنی قووڵتر یان حاڵەتی تایبەت. کاتی گونجاو: 110-140 چرکە.
   - پرسیاری ٥ (difficultyLevel 5, difficultyLabel: "شارەزا"): قورسترین ئاڵنگاری / پێکەوەبەستنی فرەقۆناغ. کاتی گونجاو: 150-180 چرکە (زۆرترین 180 چرکە / ٣ خولەک).
3. قورسی و درێژیی خوێندنەوە/حیسابکردنی هەر پرسیارێک هەڵبسەنگێنە و ژمارەی تەواوی timeLimitSeconds لە نێوان 30 بۆ 180 چرکە دابنێ کە لە Q1 بۆ Q5 زیاد بکات.
4. مەرجی زۆر گرنگ بۆ OPTIONS: ڕیزبەندی "options" بۆ هەر پرسیارێک دەبێت بە تەواوی ٤ دانە ڕشتەی جیاواز و سەربەخۆ لەخۆبگرێت (هەرگیز وەڵامەکان مەکە ناو یەک ڕشتەوە). "correctIndex" دەبێت 0، 1، 2، یان 3 بێت.
5. بۆ هەر پرسیارێک "solutionSteps" (٣ بۆ ٤ هەنگاوی ژمارەدار) بە کوردی سۆرانی دابنێ کە چۆنیەتی گەیشتن بە وەڵامی ڕاست ڕوون بکاتەوە.`;

    const lessonSchema = {
      type: "object",
      properties: {
        title: { type: "string" },
        overview: { type: "string" },
        keyConcepts: {
          type: "array",
          items: { type: "string" },
        },
        questions: {
          type: "array",
          minItems: 5,
          maxItems: 5,
          items: {
            type: "object",
            properties: {
              prompt: { type: "string" },
              options: {
                type: "array",
                minItems: 4,
                maxItems: 4,
                items: { type: "string" },
              },
              correctIndex: { type: "integer" },
              difficultyLevel: { type: "integer" },
              difficultyLabel: { type: "string" },
              timeLimitSeconds: { type: "integer" },
              solutionSteps: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    stepNumber: { type: "integer" },
                    title: { type: "string" },
                    explanation: { type: "string" },
                  },
                  required: ["stepNumber", "title", "explanation"],
                },
              },
            },
            required: [
              "prompt",
              "options",
              "correctIndex",
              "difficultyLevel",
              "difficultyLabel",
              "timeLimitSeconds",
              "solutionSteps",
            ],
          },
        },
      },
      required: ["title", "overview", "keyConcepts", "questions"],
    };

    const runOnce = async () => {
      const interaction = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        input: prompt,
        system_instruction:
          "تۆ پسپۆڕێکی دیزاینی پرۆگرامیت و وانەی کورت و گونجاو بۆ مۆبایل بە زمانی کوردی سۆرانی دروست دەکەیت بە قورسیی پلەبەند و کاتی واقیعی لە نێوان 30 بۆ 180 چرکە. هەموو دەقەکان (ناونیشان، پوختە، پرسیارەکان، هەڵبژاردەکان، ئاستی قورسی، و هەنگاوەکانی شیکار) دەبێت بە کوردی سۆرانی بن. هەمیشە بە تەواوی ٤ توخمی جیاواز لە ناو options بگەڕێنەوە.",
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: lessonSchema,
        },
      });
      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        throw new Error("زیرەکی دەستکرد ناوەڕۆکی وانەی نەگەڕاندەوە.");
      }
      return JSON.parse(rawText) as GeneratedLessonPayload;
    };

    let generated = await runOnce();
    const hasInvalid = (payload: GeneratedLessonPayload) =>
      !Array.isArray(payload.questions) ||
      payload.questions.length < 5 ||
      payload.questions
        .slice(0, 5)
        .some(
          (q) =>
            !Array.isArray(q.options) ||
            q.options.filter((o) => String(o).trim().length > 0).length < 4
        );

    if (hasInvalid(generated)) {
      generated = await runOnce();
    }
    if (!generated.questions || generated.questions.length < 5) {
      throw new Error("زیرەکی دەستکرد کەمتر لە ٥ پرسیاری گەڕاندەوە. تکایە دووبارە هەوڵ بدەوە.");
    }
    return generated;
  }

  // Generate a 5-question AI lesson (starts as Draft so teacher can reroll or publish)
  app.post("/api/rooms/:roomId/lessons/generate", async (req, res) => {
    const normalizedId = normalizeRoomId(req.params.roomId);
    const room = db.rooms[normalizedId];
    if (!room) {
      res.status(404).json({ error: "پۆل نەدۆزرایەوە." });
      return;
    }

    const { topic, teacherId, instruction } = req.body ?? {};
    const cleanTopic = String(topic || "").trim().slice(0, 120);
    if (!cleanTopic) {
      res.status(400).json({ error: "تکایە ناونیشانی وانەیەک بنووسە." });
      return;
    }
    if (room.teacherId !== teacherId) {
      res.status(403).json({ error: "تەنها مامۆستای پۆل دەتوانێت وانە دروست بکات." });
      return;
    }

    try {
      const generated = await generateFullLessonFromAI(
        room.subject,
        cleanTopic,
        instruction
      );
      const normalizedQuestions = normalizeFiveQuestions(generated.questions);

      const lesson: Lesson = {
        id: `lsn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        roomId: normalizedId,
        topic: cleanTopic,
        title: String(generated.title || cleanTopic).trim(),
        overview: String(generated.overview || "").trim(),
        keyConcepts: (generated.keyConcepts || []).slice(0, 5).map(String),
        questions: normalizedQuestions,
        status: "draft",
        createdAt: Date.now(),
        createdBy: room.teacherName,
      };

      db.lessons[lesson.id] = lesson;
      saveDatabase();
      res.status(201).json({ lesson });
    } catch (err) {
      console.error("AI Lesson Generation Error:", err);
      const message =
        err instanceof Error ? err.message : "دروستکردنی وانەی زیرەکی دەستکرد سەرکەوتوو نەبوو.";
      res.status(500).json({ error: message });
    }
  });

  // Teacher rerolls entire lesson, all 5 questions, or a single question (with optional instruction)
  app.post("/api/lessons/:lessonId/reroll", async (req, res) => {
    const { lessonId } = req.params;
    const lesson = db.lessons[lessonId];
    if (!lesson) {
      res.status(404).json({ error: "وانە نەدۆزرایەوە." });
      return;
    }
    const room = db.rooms[lesson.roomId];
    const { teacherId, mode, questionIndex, instruction } = req.body ?? {};
    if (!room || room.teacherId !== teacherId) {
      res.status(403).json({ error: "تەنها مامۆستای پۆل دەتوانێت وانە نوێ بکاتەوە." });
      return;
    }

    try {
      const ai = getAiClient();
      const extraNote = instruction ? String(instruction).trim().slice(0, 300) : "";

      if (mode === "single_question") {
        const qIdx = Number(questionIndex);
        const existingQ = lesson.questions[qIdx];
        if (!existingQ) {
          res.status(400).json({ error: "ژمارەی پرسیار هەڵەیە." });
          return;
        }
        const prevLimit = qIdx > 0 ? lesson.questions[qIdx - 1].timeLimitSeconds : 30;
        const nextLimit =
          qIdx < lesson.questions.length - 1
            ? lesson.questions[qIdx + 1].timeLimitSeconds
            : 180;
        const minSec = qIdx === 0 ? 30 : Math.min(180, prevLimit + 5);
        const maxSec = qIdx === 4 ? 180 : Math.max(minSec, nextLimit - 5);

        const qPrompt = `پرسیارێکی تەواو نوێ بۆ پرسیاری ${qIdx + 1} بنووسە (جیاواز بێت لە: "${existingQ.prompt}") بۆ وانەی "${lesson.title}" لە بابەتی "${room.subject}" (تەوەر: "${lesson.topic}").
هەموو دەقەکان (پرسیار، هەر ٤ هەڵبژاردەکە، و هەنگاوەکانی شیکار) دەبێت بە کوردی سۆرانی پاراو بن.
ئاستی قورسی: ${existingQ.difficultyLevel}/5 (${existingQ.difficultyLabel}).
کاتی دیاریکراو (timeLimitSeconds) دەبێت ژمارەی تەواو بێت لە نێوان ${minSec} و ${maxSec} چرکە بەپێی قورسی.
${extraNote ? `ڕێنمایی مامۆستا: "${extraNote}"` : ""}
مەرجی گرنگ: "options" دەبێت بە تەواوی ٤ ڕشتەی جیاواز بێت، "correctIndex" لە 0..3 بێت، و "solutionSteps" (٣-٤ هەنگاو بە کوردی سۆرانی) تێدابێت.`;

        const interaction = await ai.interactions.create({
          model: "gemini-4-hydrogen",
          input: qPrompt,
          system_instruction:
            "تۆ پسپۆڕێکی دیزاینی پرسیاریت و پرسیارێکی تاقیکردنەوە بە زمانی کوردی سۆرانی دەگۆڕیتەوە. هەمیشە بە کوردی سۆرانی بنووسە، بە تەواوی ٤ هەڵبژاردەی جیاواز و ٣-٤ هەنگاوی شیکار بگەڕێنەوە.",
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                prompt: { type: "string" },
                options: {
                  type: "array",
                  minItems: 4,
                  maxItems: 4,
                  items: { type: "string" },
                },
                correctIndex: { type: "integer" },
                timeLimitSeconds: { type: "integer" },
                solutionSteps: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      stepNumber: { type: "integer" },
                      title: { type: "string" },
                      explanation: { type: "string" },
                    },
                    required: ["stepNumber", "title", "explanation"],
                  },
                },
              },
              required: [
                "prompt",
                "options",
                "correctIndex",
                "timeLimitSeconds",
                "solutionSteps",
              ],
            },
          },
        });

        const rawQ = interaction.output_text?.trim();
        if (!rawQ) throw new Error("زیرەکی دەستکرد پرسیاری بەتاڵی گەڕاندەوە.");
        const parsed = JSON.parse(rawQ) as GeneratedQuestionRaw;
        const cleanOpts = (parsed.options || [])
          .map((o) => String(o).trim())
          .filter(Boolean)
          .slice(0, 4);
        if (cleanOpts.length < 4) {
          throw new Error("زیرەکی دەستکرد هەڵبژاردەی ناتەواوی گەڕاندەوە. تکایە دووبارە هەوڵ بدەوە.");
        }
        const safeCorrect =
          Number.isInteger(parsed.correctIndex) &&
          parsed.correctIndex >= 0 &&
          parsed.correctIndex < 4
            ? parsed.correctIndex
            : 0;
        const clampedTime = Math.max(
          minSec,
          Math.min(maxSec, Math.round(Number(parsed.timeLimitSeconds) || existingQ.timeLimitSeconds))
        );

        lesson.questions[qIdx] = {
          index: qIdx,
          prompt: String(parsed.prompt || "").trim(),
          options: cleanOpts,
          correctIndex: safeCorrect,
          difficultyLevel: existingQ.difficultyLevel,
          difficultyLabel: existingQ.difficultyLabel,
          timeLimitSeconds: clampedTime,
          solutionSteps: (parsed.solutionSteps || []).slice(0, 5).map((s, i) => ({
            stepNumber: Number(s.stepNumber) || i + 1,
            title: String(s.title || `هەنگاوی ${i + 1}`).trim(),
            explanation: String(s.explanation || "").trim(),
          })),
        };
      } else if (mode === "all_questions") {
        const regenerated = await generateFullLessonFromAI(
          room.subject,
          lesson.topic,
          extraNote ||
            `چەمکی سەرەکی وانەی "${lesson.title}" بپارێزە، بەڵام ٥ پرسیاری تەواو نوێ و جیاواز لە پێشوو بە کوردی سۆرانی دروست بکە.`
        );
        lesson.questions = normalizeFiveQuestions(regenerated.questions);
      } else {
        const regenerated = await generateFullLessonFromAI(
          room.subject,
          lesson.topic,
          extraNote
        );
        lesson.title = String(regenerated.title || lesson.topic).trim();
        lesson.overview = String(regenerated.overview || "").trim();
        lesson.keyConcepts = (regenerated.keyConcepts || []).slice(0, 5).map(String);
        lesson.questions = normalizeFiveQuestions(regenerated.questions);
      }

      saveDatabase();
      res.json({ lesson });
    } catch (err) {
      console.error("AI Reroll Error:", err);
      res.status(500).json({
        error: err instanceof Error ? err.message : "نوێکردنەوە سەرکەوتوو نەبوو.",
      });
    }
  });

  // Teacher manually enters a question; AI researches step-by-step solution, 4 options, correct answer & timer
  app.post("/api/lessons/:lessonId/custom-question", async (req, res) => {
    const { lessonId } = req.params;
    const lesson = db.lessons[lessonId];
    if (!lesson) {
      res.status(404).json({ error: "وانە نەدۆزرایەوە." });
      return;
    }
    const room = db.rooms[lesson.roomId];
    const { teacherId, questionIndex, customPrompt } = req.body ?? {};
    if (!room || room.teacherId !== teacherId) {
      res.status(403).json({ error: "تەنها مامۆستای پۆل دەتوانێت پرسیار دەستکاری بکات." });
      return;
    }

    const qIdx = Number(questionIndex);
    const existingQ = lesson.questions[qIdx];
    if (!existingQ) {
      res.status(400).json({ error: "جێگای پرسیار هەڵەیە." });
      return;
    }

    const cleanPrompt = String(customPrompt || "").trim().slice(0, 1000);
    if (!cleanPrompt) {
      res.status(400).json({ error: "تکایە سەرەتا پرسیارەکەت بنووسە." });
      return;
    }

    try {
      const ai = getAiClient();
      const researchPrompt = `مامۆستای بابەتی "${room.subject}" بە دەست ئەم پرسیارەی بۆ پرسیاری ${qIdx + 1} لە وانەی "${lesson.title}" (تەوەر: "${lesson.topic}") نووسیوە:

"${cleanPrompt}"

ئەرکی تۆ:
1. بە وردی لێکۆڵینەوە بکە و ئەم پرسیارە هەنگاو بە هەنگاو لە بنەما سەرەتاییەکانەوە شیکار بکە.
2. ڕیزبەندی "options" دروست بکە بە تەواوی ٤ هەڵبژاردەی جیاواز بە زمانی کوردی سۆرانی: ١ وەڵامی تەواو ڕاست و ٣ وەڵامی هەڵەی واقیعی (هەڵەی باوی قوتابییان). "correctIndex" (0، 1، 2، یان 3) دابنێ بۆ وەڵامە ڕاستەکە.
3. قورسی ئەم پرسیارە هەڵبسەنگێنە (difficultyLevel لە 1 بۆ 5 و ناوی ئاستێکی یەک وشەیی بە کوردی وەک "بنەڕەتی"، "سەرەکی"، "جێبەجێکراو"، "ئاڵۆز"، یان "شارەزا") و کاتێکی واقیعی "timeLimitSeconds" لە نێوان 30 و 180 چرکە دابنێ (زۆرترین ٣ خولەک).
4. "solutionSteps" (٣ بۆ ٥ هەنگاوی ڕوون و ژمارەدار) بە کوردی سۆرانی بنووسە کە تەواوی شیکارە زانستییەکە ڕوون بکاتەوە.`;

      const interaction = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        input: researchPrompt,
        system_instruction:
          "تۆ توێژەر و مامۆستایەکی پسپۆڕیت. پرسیاری تایبەتی مامۆستا بە وردی شیکار بکە، ٤ هەڵبژاردەی جیاواز بە کوردی سۆرانی لەگەڵ ١ وەڵامی پشتڕاستکراو دروست بکە، کاتی قورسی (30-180 چرکە) دیاری بکە، و شیکاری هەنگاو بە هەنگاو بە کوردی سۆرانی بنووسە.",
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              refinedPrompt: { type: "string" },
              options: {
                type: "array",
                minItems: 4,
                maxItems: 4,
                items: { type: "string" },
              },
              correctIndex: { type: "integer" },
              difficultyLevel: { type: "integer" },
              difficultyLabel: { type: "string" },
              timeLimitSeconds: { type: "integer" },
              solutionSteps: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    stepNumber: { type: "integer" },
                    title: { type: "string" },
                    explanation: { type: "string" },
                  },
                  required: ["stepNumber", "title", "explanation"],
                },
              },
            },
            required: [
              "options",
              "correctIndex",
              "difficultyLevel",
              "difficultyLabel",
              "timeLimitSeconds",
              "solutionSteps",
            ],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) throw new Error("زیرەکی دەستکرد شیکاری بۆ پرسیارەکەت نەگەڕاندەوە.");
      const parsed = JSON.parse(raw) as {
        refinedPrompt?: string;
        options: string[];
        correctIndex: number;
        difficultyLevel: number;
        difficultyLabel: string;
        timeLimitSeconds: number;
        solutionSteps: Array<{
          stepNumber: number;
          title: string;
          explanation: string;
        }>;
      };

      const cleanOpts = (parsed.options || [])
        .map((o) => String(o).trim())
        .filter(Boolean)
        .slice(0, 4);
      if (cleanOpts.length < 4) {
        throw new Error("زیرەکی دەستکرد نەیتوانی ٤ هەڵبژاردەی جیاواز دروست بکات. تکایە دووبارە هەوڵ بدەوە.");
      }

      const safeCorrect =
        Number.isInteger(parsed.correctIndex) &&
        parsed.correctIndex >= 0 &&
        parsed.correctIndex < 4
          ? parsed.correctIndex
          : 0;

      const safeDiff = Math.max(
        1,
        Math.min(5, Math.round(Number(parsed.difficultyLevel) || existingQ.difficultyLevel))
      ) as 1 | 2 | 3 | 4 | 5;

      const safeTimer = Math.max(
        30,
        Math.min(180, Math.round(Number(parsed.timeLimitSeconds) || existingQ.timeLimitSeconds))
      );

      lesson.questions[qIdx] = {
        index: qIdx,
        prompt: cleanPrompt,
        options: cleanOpts,
        correctIndex: safeCorrect,
        difficultyLevel: safeDiff,
        difficultyLabel: String(parsed.difficultyLabel || existingQ.difficultyLabel).trim(),
        timeLimitSeconds: safeTimer,
        solutionSteps: (parsed.solutionSteps || []).slice(0, 5).map((s, i) => ({
          stepNumber: Number(s.stepNumber) || i + 1,
          title: String(s.title || `هەنگاوی ${i + 1}`).trim(),
          explanation: String(s.explanation || "").trim(),
        })),
      };

      saveDatabase();
      res.json({ lesson });
    } catch (err) {
      console.error("Custom Question AI Research Error:", err);
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : "لێکۆڵینەوە بۆ پرسیاری تایبەت سەرکەوتوو نەبوو.",
      });
    }
  });

  // Teacher publishes a draft lesson to students
  app.post("/api/lessons/:lessonId/publish", (req, res) => {
    const { lessonId } = req.params;
    const lesson = db.lessons[lessonId];
    if (!lesson) {
      res.status(404).json({ error: "وانە نەدۆزرایەوە." });
      return;
    }
    const room = db.rooms[lesson.roomId];
    const { teacherId } = req.body ?? {};
    if (!room || room.teacherId !== teacherId) {
      res.status(403).json({ error: "تەنها مامۆستای پۆل دەتوانێت وانە بڵاو بکاتەوە." });
      return;
    }

    lesson.status = "published";
    saveDatabase();
    res.json({ lesson });
  });

  // Teacher deletes a lesson (and its attempts)
  app.delete("/api/lessons/:lessonId", (req, res) => {
    const { lessonId } = req.params;
    const lesson = db.lessons[lessonId];
    if (!lesson) {
      res.status(404).json({ error: "وانە نەدۆزرایەوە." });
      return;
    }
    const room = db.rooms[lesson.roomId];
    const teacherId = String(
      req.body?.teacherId || req.query.teacherId || ""
    ).trim();
    if (!room || room.teacherId !== teacherId) {
      res.status(403).json({ error: "تەنها مامۆستای پۆل دەتوانێت وانە بسڕێتەوە." });
      return;
    }

    delete db.lessons[lessonId];
    for (const key of Object.keys(db.attempts)) {
      if (db.attempts[key].lessonId === lessonId) {
        delete db.attempts[key];
      }
    }
    saveDatabase();
    res.json({ deletedId: lessonId });
  });

  // Record a student answer OR timeout, and if answered in time, generate AI multi-step solution analysis
  app.post("/api/lessons/:lessonId/attempt", async (req, res) => {
    const { lessonId } = req.params;
    const lesson = db.lessons[lessonId];
    if (!lesson) {
      res.status(404).json({ error: "وانە نەدۆزرایەوە." });
      return;
    }
    if (lesson.status === "draft") {
      res.status(403).json({ error: "ئەم وانەیە هێشتا بڵاو نەکراوەتەوە." });
      return;
    }

    const {
      questionIndex,
      studentUserId,
      studentId,
      studentName,
      status,
      selectedOptionIndex,
      timeSpentSeconds,
    } = req.body ?? {};

    const qIdx = Number(questionIndex);
    const question = lesson.questions[qIdx];
    if (!question) {
      res.status(400).json({ error: "ژمارەی پرسیار هەڵەیە." });
      return;
    }
    if (!studentUserId || !studentName || !studentId) {
      res.status(400).json({ error: "ناسنامەی قوتابی پێویستە." });
      return;
    }

    const attemptId = `${lessonId}_${studentUserId}_q${qIdx}`;
    if (db.attempts[attemptId]) {
      res.json({ attempt: db.attempts[attemptId] });
      return;
    }

    const isTimeout = status === "invalid_timeout";
    const clampedSpent = Math.max(
      1,
      Math.min(
        question.timeLimitSeconds,
        Math.round(Number(timeSpentSeconds) || question.timeLimitSeconds)
      )
    );

    let aiStepAnalysis: AIStepAnalysis | null = null;
    let isCorrect = false;
    let cleanSelected: number | null = null;

    if (!isTimeout) {
      const selIdx = Number(selectedOptionIndex);
      if (!Number.isInteger(selIdx) || selIdx < 0 || selIdx > 3) {
        res.status(400).json({ error: "هەڵبژاردەی دیاریکراو نادروستە." });
        return;
      }
      cleanSelected = selIdx;
      isCorrect = selIdx === question.correctIndex;

      try {
        const ai = getAiClient();
        const analysisPrompt = `قوتابییەک لە وانەی "${lesson.title}" (بابەت: ${db.rooms[lesson.roomId]?.subject || "پۆل"}) وەڵامی پرسیاری ${qIdx + 1} (${question.difficultyLabel}، کاتی دیاریکراو ${question.timeLimitSeconds} چرکە)ی لە ماوەی ${clampedSpent} چرکەدا دایەوە.

پرسیار: ${question.prompt}
هەڵبژاردەکان:
0: ${question.options[0]}
1: ${question.options[1]}
2: ${question.options[2]}
3: ${question.options[3]}

هەڵبژاردەی قوتابی (${selIdx}): "${question.options[selIdx]}"
وەڵامی ڕاست (${question.correctIndex}): "${question.options[question.correctIndex]}"
ئەنجام: ${isCorrect ? "ڕاستە (CORRECT)" : "هەڵەیە (INCORRECT)"}

شیکارێکی ورد و ڕوونی هەنگاو بە هەنگاو بە زمانی کوردی سۆرانی بۆ قوتابییەکە بنووسە:
- verdict: دۆخی کورت بە کوردی سۆرانی ("شیکاری ڕاست" ئەگەر ڕاست بوو، یان "هەڵە بوو — شیکاری هەنگاو بە هەنگاو" ئەگەر هەڵە بوو).
- summary: ١ بۆ ٢ ڕستە بە کوردی سۆرانی کە ڕاستەوخۆ باسی هەڵبژاردەکەی قوتابی بکات${isCorrect ? " و بیسەلمێنێت بۆچی ڕاستە" : " و بە وردی ڕوونی بکاتەوە بۆچی هەڵبژاردەکەی هەڵەیە و وەڵامی ڕاست کامەیە"}.
- steps: ٣ بۆ ٥ هەنگاوی ژمارەدار و ڕوون بە کوردی سۆرانی کە تەواوی ڕێگای شیکارەکە لە سەرەتاوە تا کۆتایی ڕوون بکاتەوە.
- keyTakeaway: ١ یاسا یان تێبینی پوخت بە کوردی سۆرانی بۆ لەبیرنەکردن.`;

        const interaction = await ai.interactions.create({
          model: "gemini-4-hydrogen",
          input: analysisPrompt,
          system_instruction:
            "تۆ مامۆستایەکی ڕوون و بەسەبریت کە شیکاری تەواوی هەنگاو بە هەنگاو بە زمانی کوردی سۆرانی دوای وەڵامدانەوەی قوتابی دەنووسێت، بەتایبەتی بۆ ڕوونکردنەوەی هەڵەکان کاتێک قوتابی وەڵامی هەڵە هەڵدەبژێرێت.",
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                verdict: { type: "string" },
                summary: { type: "string" },
                steps: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      stepNumber: { type: "integer" },
                      title: { type: "string" },
                      explanation: { type: "string" },
                    },
                    required: ["stepNumber", "title", "explanation"],
                  },
                },
                keyTakeaway: { type: "string" },
              },
              required: ["verdict", "summary", "steps", "keyTakeaway"],
            },
          },
        });

        const rawAnalysis = interaction.output_text?.trim();
        if (rawAnalysis) {
          aiStepAnalysis = JSON.parse(rawAnalysis) as AIStepAnalysis;
        }
      } catch (err) {
        console.error("AI Step Analysis Error (using fallback steps):", err);
      }

      // Guaranteed step-by-step fallback if AI live analysis returned empty or errored
      if (
        !aiStepAnalysis ||
        !Array.isArray(aiStepAnalysis.steps) ||
        aiStepAnalysis.steps.length === 0
      ) {
        const chosenText = question.options[selIdx];
        const correctText = question.options[question.correctIndex];
        aiStepAnalysis = {
          verdict: isCorrect
            ? "وەڵامی ڕاست"
            : "هەڵە بوو — شیکاری هەنگاو بە هەنگاو",
          summary: isCorrect
            ? `تۆ "${chosenText}"ت هەڵبژارد، کە وەڵامی ڕاستە.`
            : `تۆ "${chosenText}"ت هەڵبژارد، کە هەڵەیە. وەڵامی ڕاست بریتییە لە "${correctText}". تکایە شیکاری هەنگاو بە هەنگاوی خوارەوە ببینە.`,
          steps:
            question.solutionSteps && question.solutionSteps.length > 0
              ? question.solutionSteps
              : [
                  {
                    stepNumber: 1,
                    title: "ناسینەوەی چەمکی سەرەکی",
                    explanation: `بە وردی سەرنجی پرسیارەکە بدە: ${question.prompt}`,
                  },
                  {
                    stepNumber: 2,
                    title: "پشتڕاستکردنەوەی وەڵامی ڕاست",
                    explanation: `وەڵامی ڕاست بریتییە لە "${correctText}". بەراوردی بکە کە بۆچی "${chosenText}" مەرجەکان جێبەجێ ناکات.`,
                  },
                ],
          keyTakeaway: `هەمیشە پێش هەڵبژاردنی وەڵام هەموو مەرجەکانی "${lesson.topic}" بپشکنە.`,
        };
      }
    }

    const attempt: QuestionAttempt = {
      id: attemptId,
      roomId: lesson.roomId,
      lessonId,
      questionIndex: qIdx,
      studentUserId: String(studentUserId),
      studentId: String(studentId),
      studentName: String(studentName),
      status: isTimeout ? "invalid_timeout" : "answered",
      selectedOptionIndex: cleanSelected,
      isCorrect,
      timeSpentSeconds: isTimeout ? question.timeLimitSeconds : clampedSpent,
      timeLimitSeconds: question.timeLimitSeconds,
      aiStepAnalysis,
      answeredAt: Date.now(),
    };

    db.attempts[attemptId] = attempt;
    saveDatabase();
    res.status(201).json({ attempt });
  });

  // Create Peer Question Homework (Teacher specifies prompt + Topic X and Topic Y — NO AI here)
  app.post("/api/rooms/:roomId/homeworks", (req, res) => {
    const normalizedId = normalizeRoomId(req.params.roomId);
    const room = db.rooms[normalizedId];
    if (!room) {
      res.status(404).json({ error: "پۆل نەدۆزرایەوە." });
      return;
    }

    const { teacherId, title, teacherPrompt, topicX, topicY } = req.body ?? {};
    if (room.teacherId !== teacherId) {
      res.status(403).json({ error: "تەنها مامۆستا دەتوانێت ئەرکی ماڵەوە دابنێت." });
      return;
    }

    const cleanTitle = String(title || "").trim().slice(0, 100);
    const cleanPrompt = String(teacherPrompt || "").trim().slice(0, 600);
    const cleanX = String(topicX || "").trim().slice(0, 80);
    const cleanY = String(topicY || "").trim().slice(0, 80);

    if (!cleanPrompt || !cleanX || !cleanY) {
      res.status(400).json({
        error: "تکایە ڕێنمایی ئەرک، بابەتی X و بابەتی Y بنووسە.",
      });
      return;
    }

    const hw: PeerHomework = {
      id: `hw_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      roomId: normalizedId,
      title: cleanTitle || `دروستکردنی پرسیار لەسەر ${cleanX} و ${cleanY}`,
      teacherPrompt: cleanPrompt,
      topicX: cleanX,
      topicY: cleanY,
      createdAt: Date.now(),
      createdByName: room.teacherName,
    };

    db.homeworks[hw.id] = hw;
    saveDatabase();
    res.status(201).json({ homework: hw });
  });

  // Student submits a text question for Peer Homework (NO AI solutions here)
  app.post("/api/homeworks/:homeworkId/submissions", (req, res) => {
    const { homeworkId } = req.params;
    const hw = db.homeworks[homeworkId];
    if (!hw) {
      res.status(404).json({ error: "ئەرکی ماڵەوە نەدۆزرایەوە." });
      return;
    }

    const {
      studentUserId,
      studentId,
      studentName,
      studentQuestionText,
    } = req.body ?? {};

    const cleanText = String(studentQuestionText || "").trim().slice(0, 1500);
    if (!cleanText) {
      res.status(400).json({ error: "تکایە سەرەتا دەقی پرسیارەکەت بنووسە." });
      return;
    }
    if (!studentUserId || !studentId || !studentName) {
      res.status(400).json({ error: "زانیاری قوتابی پێویستە." });
      return;
    }

    const submission: HomeworkSubmission = {
      id: `sub_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      homeworkId,
      roomId: hw.roomId,
      studentUserId: String(studentUserId),
      studentId: String(studentId),
      studentName: String(studentName),
      studentQuestionText: cleanText,
      submittedAt: Date.now(),
      teacherReview: null,
    };

    db.submissions[submission.id] = submission;
    saveDatabase();
    res.status(201).json({ submission });
  });

  // Teacher reviews and answers a student's submitted question directly (NO AI solutions)
  app.post("/api/submissions/:submissionId/review", (req, res) => {
    const { submissionId } = req.params;
    const submission = db.submissions[submissionId];
    if (!submission) {
      res.status(404).json({ error: "وەڵام نەدۆزرایەوە." });
      return;
    }

    const room = db.rooms[submission.roomId];
    const { teacherId, answerText, feedbackNote, status } = req.body ?? {};
    if (!room || room.teacherId !== teacherId) {
      res.status(403).json({ error: "تەنها مامۆستای پۆل دەتوانێت پێداچوونەوە بکات." });
      return;
    }

    const cleanAnswer = String(answerText || "").trim().slice(0, 1500);
    const cleanFeedback = String(feedbackNote || "").trim().slice(0, 600);
    if (!cleanAnswer) {
      res.status(400).json({ error: "تکایە وەڵامی خۆت بۆ پرسیاری قوتابییەکە بنووسە." });
      return;
    }

    const allowedStatus =
      status === "approved" || status === "needs_revision"
        ? status
        : "reviewed";

    submission.teacherReview = {
      answerText: cleanAnswer,
      feedbackNote: cleanFeedback,
      status: allowedStatus,
      reviewedAt: Date.now(),
      teacherName: room.teacherName,
    };

    saveDatabase();
    res.json({ submission });
  });

  const httpServer = http.createServer(app);

  // Vite middleware for dev, static dist for prod
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
        hmr:
          process.env.DISABLE_HMR === "true"
            ? false
            : { server: httpServer },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`ClassPulse server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
