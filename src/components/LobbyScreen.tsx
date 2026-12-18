import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  ChevronRight,
  LogOut,
  Pencil,
  Plus,
  QrCode,
  Sparkles,
  Users,
} from "lucide-react";
import type { Room, UserProfile } from "../types";
import { extractRoomCodeFromInput } from "../utils/auth";
import { PWAInstallButton } from "./PWAInstallButton";
import { EditNameModal } from "./EditNameModal";

interface LobbyScreenProps {
  user: UserProfile;
  pendingRoomCode: string | null;
  onClearPendingRoom: () => void;
  onEnterRoom: (roomId: string, entryRole: "teacher" | "student") => void;
  onUpdateName: (fullName: string) => Promise<void>;
  onSignOut: () => void;
}

const PRESET_SUBJECTS = [
  { label: "بیرکاری", code: "MAT" },
  { label: "فیزیا", code: "PHY" },
  { label: "کیمیا", code: "CHM" },
  { label: "زیندەزانی", code: "BIO" },
  { label: "زانستی کۆمپیوتەر", code: "CSC" },
  { label: "مێژوو", code: "HIS" },
  { label: "ئابووری", code: "ECO" },
  { label: "ئەدەب", code: "LIT" },
];

const CUSTOM_SUBJECT_KEY = "__CUSTOM__";

function suggestRoomCode(subjectLabel: string): string {
  const matched = PRESET_SUBJECTS.find((s) => s.label === subjectLabel);
  const prefix =
    matched?.code ||
    subjectLabel
      .replace(/[^A-Za-z]/g, "")
      .slice(0, 3)
      .toUpperCase() ||
    "CLS";
  const num = Math.floor(100 + Math.random() * 899);
  return `${prefix}-${num}`;
}

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  user,
  pendingRoomCode,
  onClearPendingRoom,
  onEnterRoom,
  onUpdateName,
  onSignOut,
}) => {
  const [mode, setMode] = useState<"join" | "create">("join");
  const [myRooms, setMyRooms] = useState<Room[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [isEditNameOpen, setIsEditNameOpen] = useState(false);

  // Join state
  const [joinInput, setJoinInput] = useState(pendingRoomCode || "");
  const [joinError, setJoinError] = useState("");
  const [joining, setJoining] = useState(false);

  // Create teacher room state
  const [subject, setSubject] = useState("بیرکاری");
  const [customSubject, setCustomSubject] = useState("");
  const [roomIdInput, setRoomIdInput] = useState(() =>
    suggestRoomCode("بیرکاری")
  );
  const [roomTitle, setRoomTitle] = useState("");
  const [createError, setCreateError] = useState("");
  const [creating, setCreating] = useState(false);

  const fetchRooms = async () => {
    try {
      const res = await fetch(`/api/rooms?userId=${encodeURIComponent(user.id)}`);
      if (res.ok) {
        const data = await res.json();
        setMyRooms(data.rooms || []);
      }
    } catch {
      // ignore initial load errors
    } finally {
      setLoadingRooms(false);
    }
  };

  useEffect(() => {
    fetchRooms();
  }, [user.id]);

  // If user arrived via ?room=CODE invite link, auto-attempt join once in Student Mode
  useEffect(() => {
    if (!pendingRoomCode) return;
    let active = true;
    (async () => {
      setJoining(true);
      setJoinError("");
      try {
        const res = await fetch("/api/rooms/join", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ roomId: pendingRoomCode, user }),
        });
        const data = await res.json();
        if (!active) return;
        if (res.ok && data.room) {
          onClearPendingRoom();
          onEnterRoom(data.room.id, "student");
        } else {
          setJoinError(data.error || "نەتوانرا لە ڕێگەی بەستەرەوە بەشداری پۆل بیت.");
          onClearPendingRoom();
        }
      } catch {
        if (active) {
          setJoinError("هەڵەی تۆڕ لە کاتی چوونەژوورەوە بۆ پۆل.");
          onClearPendingRoom();
        }
      } finally {
        if (active) setJoining(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [pendingRoomCode]);

  const handleSubjectPick = (subj: string) => {
    setSubject(subj);
    if (subj !== CUSTOM_SUBJECT_KEY) {
      setRoomIdInput(suggestRoomCode(subj));
    }
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalSubject =
      subject === CUSTOM_SUBJECT_KEY ? customSubject.trim() : subject;
    if (!finalSubject) {
      setCreateError("تکایە بابەتێک دیاری بکە.");
      return;
    }
    if (!roomIdInput.trim()) {
      setCreateError("تکایە کۆدی پۆل بنووسە.");
      return;
    }
    setCreateError("");
    setCreating(true);
    try {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomId: roomIdInput,
          subject: finalSubject,
          title: roomTitle.trim() || `پۆلی ${finalSubject}`,
          teacherId: user.id,
          teacherName: user.name,
          teacherEmail: user.email,
          teacherStudentId: user.studentId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCreateError(data.error || "دروستکردنی پۆل سەرکەوتوو نەبوو.");
        return;
      }
      onEnterRoom(data.room.id, "teacher");
    } catch {
      setCreateError("نەتوانرا پەیوەندی بە سێرڤەرەوە بکرێت بۆ دروستکردنی پۆل.");
    } finally {
      setCreating(false);
    }
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    const extracted = extractRoomCodeFromInput(joinInput);
    if (!extracted) {
      setJoinError("کۆدی پۆل بنووسە یان بەستەری بانگهێشت دابنێ.");
      return;
    }
    setJoinError("");
    setJoining(true);
    try {
      const res = await fetch("/api/rooms/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomId: extracted, user }),
      });
      const data = await res.json();
      if (!res.ok) {
        setJoinError(data.error || "پۆل نەدۆزرایەوە.");
        return;
      }
      onEnterRoom(data.room.id, "student");
    } catch {
      setJoinError("هەڵەی تۆڕ لە کاتی بەشداریکردن لە پۆل.");
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-12">
      {/* Compact Sticky Top Bar */}
      <header className="sticky top-0 z-30 h-14 bg-white/90 backdrop-blur-md border-b border-slate-200 px-4">
        <div className="max-w-5xl mx-auto h-full flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {user.photoUrl ? (
              <img
                src={user.photoUrl}
                alt={user.name}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-blue-700 text-white text-xs font-bold flex items-center justify-center shrink-0">
                {user.avatarInitials}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-sm font-semibold text-slate-900 truncate">
                  {user.name}
                </span>
                <button
                  type="button"
                  onClick={() => setIsEditNameOpen(true)}
                  title="گۆڕینی ناو"
                  aria-label="گۆڕینی ناو"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-medium text-blue-700 hover:bg-blue-50 transition-colors shrink-0 cursor-pointer"
                >
                  <Pencil className="w-3 h-3" />
                  <span className="hidden sm:inline">گۆڕینی ناو</span>
                </button>
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                <span
                  dir="ltr"
                  className="font-mono font-medium text-slate-700 inline-block"
                >
                  {user.studentId}
                </span>
                <span aria-hidden="true"> · </span>
                <span dir="ltr" className="inline-block">
                  {user.email}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={onSignOut}
              className="min-h-[44px] px-3 rounded-xl text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>چوونەدەرەوە</span>
            </button>
          </div>
        </div>
      </header>

      <EditNameModal
        isOpen={isEditNameOpen}
        currentName={user.name}
        onClose={() => setIsEditNameOpen(false)}
        onSaveName={async (newName) => {
          await onUpdateName(newName);
          await fetchRooms();
        }}
      />

      <main className="max-w-5xl mx-auto px-4 pt-6 space-y-6">
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-sm">
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-2xl mb-6">
              <button
                type="button"
                onClick={() => setMode("join")}
                className={`min-h-[44px] px-3 rounded-xl text-sm font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  mode === "join"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                بەشداریکردن بە کۆد / بەستەر
              </button>
              <button
                type="button"
                onClick={() => setMode("create")}
                className={`min-h-[44px] px-3 rounded-xl text-sm font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  mode === "create"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                دروستکردنی پۆل (مامۆستا)
              </button>
            </div>

            {mode === "join" ? (
              <form onSubmit={handleJoinRoom} className="space-y-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    بەشداریکردن لە پۆل وەک قوتابی
                  </h2>
                  <p className="text-sm text-slate-600 mt-1">
                    کۆدی پۆل بنووسە یان بەستەری بانگهێشت دابنێ. بەشداریکردن بە کۆد یان بەستەر هەمیشە بە دۆخی قوتابی دەتباتە ژوورەوە.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="join-code-input"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    کۆدی پۆل یان بەستەری بانگهێشت
                  </label>
                  <div className="relative">
                    <QrCode className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="join-code-input"
                      type="text"
                      dir="ltr"
                      value={joinInput}
                      onChange={(e) => setJoinInput(e.target.value)}
                      placeholder="MAT-402 یان https://...?room=MAT-402"
                      className="w-full h-12 pr-10 pl-4 rounded-xl border border-slate-300 font-mono text-sm text-left text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                    />
                  </div>
                </div>

                {joinError && (
                  <p className="text-xs font-medium text-red-600" role="alert">
                    {joinError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={joining}
                  className="w-full min-h-[48px] px-5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <span>{joining ? "چوونەژوورەوە..." : "چوونە ناو پۆل"}</span>
                  <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                </button>
              </form>
            ) : (
              <form onSubmit={handleCreateRoom} className="space-y-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    دروستکردنی پۆلی مامۆستا
                  </h2>
                  <p className="text-sm text-slate-600 mt-1">
                    بابەتێک و کۆدێکی پۆل هەڵبژێرە بۆ ئەوەی قوتابییان بە کۆد یان بەستەر بەشداری بکەن.
                  </p>
                </div>

                <div>
                  <span className="block text-xs font-medium text-slate-700 mb-2">
                    هەڵبژاردنی بابەت
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {PRESET_SUBJECTS.map((subj) => (
                      <button
                        key={subj.label}
                        type="button"
                        onClick={() => handleSubjectPick(subj.label)}
                        className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                          subject === subj.label
                            ? "bg-blue-700 text-white border-blue-700"
                            : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                        }`}
                      >
                        {subj.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => handleSubjectPick(CUSTOM_SUBJECT_KEY)}
                      className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                        subject === CUSTOM_SUBJECT_KEY
                          ? "bg-blue-700 text-white border-blue-700"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      بابەتی تر
                    </button>
                  </div>
                </div>

                {subject === CUSTOM_SUBJECT_KEY && (
                  <div>
                    <label
                      htmlFor="custom-subject"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      ناوی بابەتی تایبەت
                    </label>
                    <input
                      id="custom-subject"
                      type="text"
                      value={customSubject}
                      onChange={(e) => setCustomSubject(e.target.value)}
                      placeholder="بۆ نموونە: کیمیای ئەندامی"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="room-id-input"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      کۆدی پۆل (Room ID)
                    </label>
                    <input
                      id="room-id-input"
                      type="text"
                      dir="ltr"
                      value={roomIdInput}
                      onChange={(e) => setRoomIdInput(e.target.value.toUpperCase())}
                      placeholder="MAT-402"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-300 font-mono text-sm font-semibold uppercase text-left text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="room-title-input"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      ناوی پۆل (ئارەزوومەندانە)
                    </label>
                    <input
                      id="room-title-input"
                      type="text"
                      value={roomTitle}
                      onChange={(e) => setRoomTitle(e.target.value)}
                      placeholder="پۆلی ١١ — بەشی ئـ"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

                {createError && (
                  <p className="text-xs font-medium text-red-600" role="alert">
                    {createError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={creating}
                  className="w-full min-h-[48px] px-5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{creating ? "دروست دەکرێت..." : "دروستکردن و کردنەوەی پۆل"}</span>
                </button>
              </form>
            )}
          </div>

          {/* User's Rooms List */}
          <div className="lg:col-span-5 bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-slate-900">پۆلەکانت</h2>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {myRooms.length} چالاک
              </span>
            </div>

            {loadingRooms ? (
              <div className="py-8 text-center text-sm text-slate-500">
                بارکردنی پۆلەکان...
              </div>
            ) : myRooms.length === 0 ? (
              <div className="py-8 px-4 text-center rounded-2xl bg-slate-50 border border-slate-100">
                <Sparkles className="w-6 h-6 text-slate-400 mx-auto mb-2" />
                <p className="text-sm font-medium text-slate-700">
                  هێشتا هیچ پۆلێکت نییە
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  وەک مامۆستا پۆلێک دروست بکە یان بە کۆدێکی پۆل بەشداری بکە.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {myRooms.map((room) => {
                  const isTeacher = room.teacherId === user.id;
                  const studentCount = room.members.filter(
                    (m) => m.role === "student"
                  ).length;
                  return (
                    <button
                      key={room.id}
                      type="button"
                      onClick={() =>
                        onEnterRoom(room.id, isTeacher ? "teacher" : "student")
                      }
                      className="w-full min-h-[64px] py-3 flex items-center justify-between gap-3 text-right hover:bg-slate-50 -mx-2 px-2 rounded-xl transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 truncate">
                          <span className="truncate">{room.title}</span>
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5 flex-wrap">
                          <span
                            dir="ltr"
                            className="font-mono font-semibold text-blue-700 inline-block"
                          >
                            {room.id}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{room.subject}</span>
                          <span aria-hidden="true">·</span>
                          <span>{isTeacher ? "مامۆستا" : "قوتابی"}</span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Users className="w-3 h-3" />
                            {studentCount}
                          </span>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 rtl:rotate-180" />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
};
