import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  Check,
  ChevronRight,
  Link2,
  Loader2,
  MessageSquareText,
  Pencil,
  Sparkles,
} from "lucide-react";
import type {
  Lesson,
  QuestionAttempt,
  RoomDetailsPayload,
  UserProfile,
} from "../types";
import { buildRoomInviteLink, formatSecondsClock } from "../utils/auth";
import { LessonPlayer } from "./LessonPlayer";
import { TeacherAnalyticsView } from "./TeacherAnalyticsView";
import { HomeworkTab } from "./HomeworkTab";
import { PWAInstallButton } from "./PWAInstallButton";
import { EditNameModal } from "./EditNameModal";

interface RoomWorkspaceProps {
  roomId: string;
  entryRole: "teacher" | "student";
  user: UserProfile;
  onUpdateName: (fullName: string) => Promise<void>;
  onExitRoom: () => void;
}

const SUBJECT_TOPIC_SUGGESTIONS: Record<string, string[]> = {
  بیرکاری: ["هاوکێشە دووجاکان", "داتاشراو و ڕێژەی گۆڕان", "درەختی ئەگەر"],
  فیزیا: ["یاساکانی نیوتن بۆ جووڵە", "جووڵەی هاوێژراوەکان", "یاسای ئۆم و سووڕە کارەباییەکان"],
  کیمیا: ["هاوکێشە کیمیاییەکان و مۆڵ", "ترش و تفت و pH", "هاوسەنگی کیمیایی"],
  زیندەزانی: ["هەناسەدانی خانەیی", "لەبەرگرتنەوەی DNA", "بۆماوەزانی مێندڵ"],
  "زانستی کۆمپیوتەر": ["بانگکردنەوەی خودی (Recursion)", "ئاڵۆزیی کات Big-O", "درەختی گەڕانی دووانی"],
  مێژوو: ["شۆڕشی پیشەسازی", "هۆکارەکانی جەنگی جیهانی یەکەم", "سەردەمی جەنگی سارد"],
  ئابووری: ["خواست و خستنەڕوو", "سیاسەتی نەختینەیی", "تێچووی دەرفەت"],
  ئەدەب: ["گێڕانەوە و گۆشەنیگا", "هێما و مەبەست لە دەقدا", "هونەری ڕەوانبێژی"],
};

export const RoomWorkspace: React.FC<RoomWorkspaceProps> = ({
  roomId,
  entryRole,
  user,
  onUpdateName,
  onExitRoom,
}) => {
  const [payload, setPayload] = useState<RoomDetailsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [activeTab, setActiveTab] = useState<"lessons" | "analytics" | "homework">(
    "lessons"
  );
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isEditNameOpen, setIsEditNameOpen] = useState(false);

  // Teacher AI lesson generator
  const [topicInput, setTopicInput] = useState("");
  const [generatingLesson, setGeneratingLesson] = useState(false);
  const [generateError, setGenerateError] = useState("");

  const fetchRoomData = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/rooms/${encodeURIComponent(roomId)}?userId=${encodeURIComponent(
          user.id
        )}&as=${encodeURIComponent(entryRole)}`
      );
      const data = await res.json();
      if (!res.ok) {
        setLoadError(data.error || "نەتوانرا زانیاری پۆل بهێنرێت.");
        return;
      }
      setPayload(data as RoomDetailsPayload);
      setLoadError("");
    } catch {
      setLoadError("هەڵەی تۆڕ لە بارکردنی پۆل.");
    } finally {
      setLoading(false);
    }
  }, [roomId, user.id, entryRole]);

  useEffect(() => {
    fetchRoomData();
    const timer = window.setInterval(fetchRoomData, 4000);
    return () => window.clearInterval(timer);
  }, [fetchRoomData]);

  const handleCopyInviteLink = async () => {
    const link = buildRoomInviteLink(roomId);
    try {
      await navigator.clipboard.writeText(link);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setCopiedLink(false);
    }
  };

  const handleGenerateLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topicInput.trim()) {
      setGenerateError("تکایە سەرەتا ناونیشانی وانەیەک هەڵبژێرە یان بنووسە.");
      return;
    }
    setGenerateError("");
    setGeneratingLesson(true);
    try {
      const res = await fetch(
        `/api/rooms/${encodeURIComponent(roomId)}/lessons/generate`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            topic: topicInput.trim(),
            teacherId: user.id,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setGenerateError(data.error || "دروستکردنی وانەی زیرەکی دەستکرد سەرکەوتوو نەبوو.");
        return;
      }
      setTopicInput("");
      await fetchRoomData();
      if (data.lesson?.id) {
        setSelectedLessonId(data.lesson.id);
      }
    } catch {
      setGenerateError("هەڵەی تۆڕ لە دروستکردنی وانە.");
    } finally {
      setGeneratingLesson(false);
    }
  };

  const handleAttemptRecorded = (attempt: QuestionAttempt) => {
    setPayload((prev) => {
      if (!prev) return prev;
      const filtered = prev.attempts.filter((a) => a.id !== attempt.id);
      return { ...prev, attempts: [...filtered, attempt] };
    });
  };

  const handleLessonUpdated = (updated: Lesson) => {
    setPayload((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        lessons: prev.lessons.map((l) => (l.id === updated.id ? updated : l)),
      };
    });
  };

  const handleLessonDeleted = (deletedId: string) => {
    setPayload((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        lessons: prev.lessons.filter((l) => l.id !== deletedId),
        attempts: prev.attempts.filter((a) => a.lessonId !== deletedId),
      };
    });
    setSelectedLessonId(null);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-600">
          <Loader2 className="w-5 h-5 animate-spin text-blue-700" />
          <span>
            بارکردنی پۆلی{" "}
            <span dir="ltr" className="font-mono inline-block">
              {roomId}
            </span>
            ...
          </span>
        </div>
      </div>
    );
  }

  if (loadError || !payload) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-center space-y-4">
        <p className="text-sm font-semibold text-red-600">
          {loadError || "پۆل نەدۆزرایەوە"}
        </p>
        <button
          type="button"
          onClick={onExitRoom}
          className="min-h-[44px] px-5 rounded-xl bg-slate-900 text-white text-sm font-semibold cursor-pointer"
        >
          گەڕانەوە بۆ پۆلەکان
        </button>
      </div>
    );
  }

  const { room, lessons, attempts, homeworks, submissions } = payload;
  const isTeacher = entryRole === "student" ? false : room.teacherId === user.id;
  const activeLesson: Lesson | undefined = lessons.find(
    (l) => l.id === selectedLessonId
  );
  const suggestions =
    SUBJECT_TOPIC_SUGGESTIONS[room.subject] || [
      "بنەما سەرەکییەکان",
      "ڕاهێنانی شیکارکردنی کێشە",
      "جێبەجێکردنی پێشکەوتوو",
    ];

  return (
    <div className="min-h-screen bg-slate-50 pb-20">
      {/* Compact Mobile Top App Bar (48px) */}
      <header className="sticky top-0 z-30 h-12 bg-white/95 backdrop-blur-md border-b border-slate-200 px-3 sm:px-4">
        <div className="max-w-5xl mx-auto h-full flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onExitRoom}
            className="min-h-[40px] px-2 -mr-1 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-100 flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
            <span className="hidden sm:inline">پۆلەکان</span>
          </button>

          <div className="min-w-0 text-center">
            <div className="text-sm font-bold text-slate-900 truncate">
              {room.subject}
              <span aria-hidden="true"> · </span>
              <span dir="ltr" className="font-mono text-blue-700 inline-block">
                {room.id}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={handleCopyInviteLink}
              className="min-h-[36px] px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                  <span>کۆپی کرا</span>
                </>
              ) : (
                <>
                  <Link2 className="w-3.5 h-3.5" />
                  <span>بەستەری پۆل</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Scrollable Content */}
      <main className="max-w-5xl mx-auto px-4 pt-5 space-y-5">
        {!activeLesson && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <div>
              <span className="font-semibold text-slate-800">{room.title}</span>
              <span aria-hidden="true"> · </span>
              <span>مامۆستا: {room.teacherName}</span>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <span>
                {user.name}
                {" · "}
                {isTeacher ? (
                  <span className="font-semibold text-blue-700">دۆخی مامۆستا</span>
                ) : (
                  <span
                    dir="ltr"
                    className="font-mono font-semibold text-slate-800 inline-block"
                  >
                    {user.studentId}
                  </span>
                )}
              </span>
              <button
                type="button"
                onClick={() => setIsEditNameOpen(true)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-medium text-blue-700 hover:bg-blue-50 transition-colors cursor-pointer"
              >
                <Pencil className="w-3 h-3" />
                <span>گۆڕینی ناو</span>
              </button>
            </div>
          </div>
        )}

        <EditNameModal
          isOpen={isEditNameOpen}
          currentName={user.name}
          onClose={() => setIsEditNameOpen(false)}
          onSaveName={async (newName) => {
            await onUpdateName(newName);
            await fetchRoomData();
          }}
        />

        {/* LESSONS TAB */}
        {activeTab === "lessons" && (
          <>
            {activeLesson ? (
              <LessonPlayer
                lesson={activeLesson}
                user={user}
                isTeacher={isTeacher}
                existingAttempts={attempts}
                onAttemptRecorded={handleAttemptRecorded}
                onLessonUpdated={handleLessonUpdated}
                onLessonDeleted={handleLessonDeleted}
                onBack={() => setSelectedLessonId(null)}
              />
            ) : (
              <div className="space-y-4">
                {isTeacher && (
                  <form
                    onSubmit={handleGenerateLesson}
                    className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-4"
                  >
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        دروستکردنی وانەی زیرەکی دەستکرد
                      </h2>
                      <p className="text-xs text-slate-600 mt-0.5">
                        تەوەری وانە هەڵبژێرە. زیرەکی دەستکرد کورتەوانەیەک لەگەڵ ٥ پرسیاری هەڵبژاردە بە کاتی گونجاوەوە (لە ٣٠ چرکەوە تا ٣ خولەک) بە کوردی سۆرانی دروست دەکات.
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {suggestions.map((sug) => (
                        <button
                          key={sug}
                          type="button"
                          onClick={() => setTopicInput(sug)}
                          className={`min-h-[36px] px-3 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                            topicInput === sug
                              ? "bg-blue-50 border-blue-600 text-blue-800"
                              : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          {sug}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <input
                        type="text"
                        value={topicInput}
                        onChange={(e) => setTopicInput(e.target.value)}
                        placeholder={`ناونیشانی وانەی ${room.subject} بنووسە...`}
                        className="flex-1 h-12 px-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                      <button
                        type="submit"
                        disabled={generatingLesson}
                        className="min-h-[48px] px-5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {generatingLesson ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>دروستکردنی ٥ پرسیار...</span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-4 h-4" />
                            <span>دروستکردنی وانە</span>
                          </>
                        )}
                      </button>
                    </div>

                    {generateError && (
                      <p className="text-xs font-medium text-red-600" role="alert">
                        {generateError}
                      </p>
                    )}
                  </form>
                )}

                {/* Lessons List */}
                <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold text-slate-900">
                      وانەکانی پۆل
                    </h2>
                    <span className="text-xs font-mono text-slate-500 tabular-nums">
                      {lessons.length} وانە
                    </span>
                  </div>

                  {lessons.length === 0 ? (
                    <div className="py-8 px-4 text-center rounded-2xl bg-slate-50 border border-slate-100">
                      <BookOpen className="w-6 h-6 text-slate-400 mx-auto mb-2" />
                      <p className="text-sm font-medium text-slate-700">
                        هێشتا هیچ وانەیەک دانەنراوە
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        {isTeacher
                          ? "تەوەرێک لە سەرەوە بنووسە بۆ دروستکردنی یەکەم وانەی ٥ پرسیاری."
                          : "مامۆستاکەت هێشتا وانەی بڵاو نەکردووەتەوە. کەمێکی تر سەردان بکەرەوە."}
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {lessons.map((lesson) => {
                        const myDone = attempts.filter(
                          (a) =>
                            a.lessonId === lesson.id &&
                            a.studentUserId === user.id
                        );
                        const myCorrect = myDone.filter((a) => a.isCorrect).length;
                        const minT = lesson.questions[0]?.timeLimitSeconds || 30;
                        const maxT =
                          lesson.questions[lesson.questions.length - 1]
                            ?.timeLimitSeconds || 180;

                        return (
                          <button
                            key={lesson.id}
                            type="button"
                            onClick={() => setSelectedLessonId(lesson.id)}
                            className="w-full py-3.5 flex items-center justify-between gap-3 text-right hover:bg-slate-50 -mx-2 px-2 rounded-xl transition-colors cursor-pointer"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="text-sm font-bold text-slate-900 truncate">
                                {lesson.title}
                              </div>
                              <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-1.5">
                                <span>{lesson.topic}</span>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">
                                  ٥ پرسیار (
                                  <span dir="ltr" className="font-mono inline-block">
                                    {formatSecondsClock(minT)}–
                                    {formatSecondsClock(maxT)}
                                  </span>
                                  )
                                </span>
                                {isTeacher ? (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span
                                      className={`font-semibold ${
                                        lesson.status === "draft"
                                          ? "text-amber-700"
                                          : "text-emerald-700"
                                      }`}
                                    >
                                      {lesson.status === "draft"
                                        ? "ڕەشنووس (پێداچوونەوە و بڵاوکردنەوە)"
                                        : "بڵاوکراوەتەوە"}
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-semibold text-blue-700">
                                      {myDone.length === 0
                                        ? "ئامادەیە بۆ دەستپێکردن"
                                        : myDone.length === lesson.questions.length
                                        ? `تەواوبوو (${myCorrect}/${lesson.questions.length})`
                                        : `${myDone.length}/${lesson.questions.length} وەڵامدراوەتەوە`}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 rtl:rotate-180" />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}

        {/* ANALYTICS / MY STATS TAB */}
        {activeTab === "analytics" && (
          <TeacherAnalyticsView
            room={room}
            lessons={lessons}
            attempts={attempts}
            user={user}
            isTeacher={isTeacher}
          />
        )}

        {/* HOMEWORK TAB */}
        {activeTab === "homework" && (
          <HomeworkTab
            roomId={room.id}
            user={user}
            isTeacher={isTeacher}
            homeworks={homeworks}
            submissions={submissions}
            onRefreshRoom={fetchRoomData}
          />
        )}
      </main>

      {/* Fixed Thumb-Zone Bottom Tab Bar (56px) */}
      <nav
        aria-label="گەڕان لە پۆلدا"
        className="fixed bottom-0 left-0 right-0 z-40 h-14 bg-white/95 backdrop-blur-md border-t border-slate-200"
      >
        <div className="max-w-5xl mx-auto h-full grid grid-cols-3">
          <button
            type="button"
            onClick={() => {
              setActiveTab("lessons");
              setSelectedLessonId(null);
            }}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
              activeTab === "lessons"
                ? "text-blue-700"
                : "text-slate-500 hover:text-slate-900"
            }`}
          >
            <BookOpen className="w-5 h-5" />
            <span>وانەکان</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("analytics")}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
              activeTab === "analytics"
                ? "text-blue-700"
                : "text-slate-500 hover:text-slate-900"
            }`}
          >
            <BarChart3 className="w-5 h-5" />
            <span>{isTeacher ? "شیکارییەکان" : "ئامارەکانم"}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("homework")}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
              activeTab === "homework"
                ? "text-blue-700"
                : "text-slate-500 hover:text-slate-900"
            }`}
          >
            <MessageSquareText className="w-5 h-5" />
            <span>ئەرکی ماڵەوە</span>
          </button>
        </div>
      </nav>
    </div>
  );
};
