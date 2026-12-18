import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  EyeOff,
  Loader2,
  PencilLine,
  Play,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import type { Lesson, QuestionAttempt, UserProfile } from "../types";
import {
  formatDurationCompact,
  formatSecondsClock,
  getOptionLetter,
} from "../utils/auth";

interface LessonPlayerProps {
  lesson: Lesson;
  user: UserProfile;
  isTeacher: boolean;
  existingAttempts: QuestionAttempt[];
  onAttemptRecorded: (attempt: QuestionAttempt) => void;
  onLessonUpdated?: (lesson: Lesson) => void;
  onLessonDeleted?: (lessonId: string) => void;
  onBack: () => void;
}

export const LessonPlayer: React.FC<LessonPlayerProps> = ({
  lesson,
  user,
  isTeacher,
  existingAttempts,
  onAttemptRecorded,
  onLessonUpdated,
  onLessonDeleted,
  onBack,
}) => {
  const myAttemptsMap = new Map<number, QuestionAttempt>();
  for (const att of existingAttempts) {
    if (att.lessonId === lesson.id && att.studentUserId === user.id) {
      myAttemptsMap.set(att.questionIndex, att);
    }
  }

  const firstUnansweredIdx = lesson.questions.findIndex(
    (q) => !myAttemptsMap.has(q.index)
  );
  const allCompleted = firstUnansweredIdx === -1;

  const [stage, setStage] = useState<"overview" | "question" | "summary">(
    allCompleted && !isTeacher ? "summary" : "overview"
  );
  const [activeIndex, setActiveIndex] = useState<number>(
    firstUnansweredIdx >= 0 ? firstUnansweredIdx : 0
  );

  // Student live timer state
  const [revealed, setRevealed] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const startedAtMsRef = useRef<number | null>(null);
  const timeoutFiredRef = useRef(false);

  // Teacher studio controls
  const [rerollInstruction, setRerollInstruction] = useState("");
  const [teacherBusyAction, setTeacherBusyAction] = useState<string | null>(null);
  const [teacherError, setTeacherError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editingQuestionIdx, setEditingQuestionIdx] = useState<number | null>(null);
  const [customQuestionDraft, setCustomQuestionDraft] = useState("");

  const currentQuestion = lesson.questions[activeIndex];
  const currentAttempt = currentQuestion
    ? myAttemptsMap.get(currentQuestion.index)
    : undefined;

  const getTimerStorageKey = (qIdx: number) =>
    `classpulse_timer_${lesson.id}_${user.id}_q${qIdx}`;

  useEffect(() => {
    if (!currentQuestion) return;
    if (myAttemptsMap.has(currentQuestion.index)) {
      localStorage.removeItem(getTimerStorageKey(currentQuestion.index));
      setRevealed(true);
      setSecondsLeft(0);
      startedAtMsRef.current = null;
      timeoutFiredRef.current = true;
    } else {
      const savedStart = localStorage.getItem(
        getTimerStorageKey(currentQuestion.index)
      );
      if (savedStart && !isTeacher) {
        const startMs = Number(savedStart);
        const elapsedSec = Math.floor((Date.now() - startMs) / 1000);
        const remaining = Math.max(0, currentQuestion.timeLimitSeconds - elapsedSec);
        startedAtMsRef.current = startMs;
        timeoutFiredRef.current = false;
        setSecondsLeft(remaining);
        setRevealed(true);
      } else {
        setRevealed(false);
        setSecondsLeft(currentQuestion.timeLimitSeconds);
        startedAtMsRef.current = null;
        timeoutFiredRef.current = false;
      }
    }
    setSubmitError("");
  }, [activeIndex, lesson.id]);

  useEffect(() => {
    if (
      stage !== "question" ||
      !revealed ||
      !currentQuestion ||
      currentAttempt ||
      isTeacher
    ) {
      return;
    }

    const tick = () => {
      if (!startedAtMsRef.current) return;
      const elapsedSec = Math.floor((Date.now() - startedAtMsRef.current) / 1000);
      const remaining = Math.max(0, currentQuestion.timeLimitSeconds - elapsedSec);
      setSecondsLeft(remaining);

      if (remaining <= 0 && !timeoutFiredRef.current) {
        timeoutFiredRef.current = true;
        handleRecordTimeout();
      }
    };

    tick();
    const interval = window.setInterval(tick, 250);
    return () => window.clearInterval(interval);
  }, [stage, revealed, activeIndex, currentAttempt, isTeacher]);

  const handleStartQuestion = () => {
    if (!currentQuestion) return;
    const now = Date.now();
    startedAtMsRef.current = now;
    localStorage.setItem(getTimerStorageKey(currentQuestion.index), String(now));
    timeoutFiredRef.current = false;
    setSecondsLeft(currentQuestion.timeLimitSeconds);
    setRevealed(true);
  };

  const handleRecordTimeout = async () => {
    if (!currentQuestion || submitting) return;
    setSubmitting(true);
    setSubmitError("");
    try {
      const res = await fetch(`/api/lessons/${lesson.id}/attempt`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionIndex: currentQuestion.index,
          studentUserId: user.id,
          studentId: user.studentId,
          studentName: user.name,
          status: "invalid_timeout",
          selectedOptionIndex: null,
          timeSpentSeconds: currentQuestion.timeLimitSeconds,
        }),
      });
      const data = await res.json();
      if (res.ok && data.attempt) {
        localStorage.removeItem(getTimerStorageKey(currentQuestion.index));
        onAttemptRecorded(data.attempt);
      } else {
        setSubmitError(data.error || "نەتوانرا تەواوبوونی کات تۆمار بکرێت.");
      }
    } catch {
      setSubmitError("هەڵەی تۆڕ لە تۆمارکردنی کات.");
    } finally {
      setSubmitting(false);
    }
  };

  const handlePickOption = async (optionIdx: number) => {
    if (
      !currentQuestion ||
      currentAttempt ||
      submitting ||
      timeoutFiredRef.current ||
      secondsLeft <= 0 ||
      isTeacher
    ) {
      return;
    }

    const elapsed = startedAtMsRef.current
      ? Math.max(1, Math.round((Date.now() - startedAtMsRef.current) / 1000))
      : currentQuestion.timeLimitSeconds - secondsLeft;

    timeoutFiredRef.current = true;
    setSubmitting(true);
    setSubmitError("");

    try {
      const res = await fetch(`/api/lessons/${lesson.id}/attempt`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionIndex: currentQuestion.index,
          studentUserId: user.id,
          studentId: user.studentId,
          studentName: user.name,
          status: "answered",
          selectedOptionIndex: optionIdx,
          timeSpentSeconds: Math.min(currentQuestion.timeLimitSeconds, elapsed),
        }),
      });
      const data = await res.json();
      if (res.ok && data.attempt) {
        localStorage.removeItem(getTimerStorageKey(currentQuestion.index));
        onAttemptRecorded(data.attempt);
      } else {
        timeoutFiredRef.current = false;
        setSubmitError(data.error || "شیکارکردنی وەڵام سەرکەوتوو نەبوو.");
      }
    } catch {
      timeoutFiredRef.current = false;
      setSubmitError("هەڵەی تۆڕ لە ناردنی وەڵام.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoNext = () => {
    if (activeIndex < lesson.questions.length - 1) {
      setActiveIndex(activeIndex + 1);
    } else {
      setStage("summary");
    }
  };

  // TEACHER STUDIO ACTIONS
  const handleReroll = async (
    mode: "lesson" | "all_questions" | "single_question",
    qIdx?: number
  ) => {
    setTeacherError("");
    const actionKey =
      mode === "single_question" ? `reroll_q${qIdx}` : `reroll_${mode}`;
    setTeacherBusyAction(actionKey);
    try {
      const res = await fetch(`/api/lessons/${lesson.id}/reroll`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teacherId: user.id,
          mode,
          questionIndex: qIdx,
          instruction: rerollInstruction.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTeacherError(data.error || "نوێکردنەوە سەرکەوتوو نەبوو.");
        return;
      }
      if (data.lesson && onLessonUpdated) {
        onLessonUpdated(data.lesson);
      }
    } catch {
      setTeacherError("هەڵەی تۆڕ لە کاتی نوێکردنەوە.");
    } finally {
      setTeacherBusyAction(null);
    }
  };

  const handleCustomQuestionSubmit = async (qIdx: number) => {
    if (!customQuestionDraft.trim()) {
      setTeacherError("تکایە سەرەتا پرسیاری تایبەتی خۆت بنووسە.");
      return;
    }
    setTeacherError("");
    setTeacherBusyAction(`custom_q${qIdx}`);
    try {
      const res = await fetch(`/api/lessons/${lesson.id}/custom-question`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teacherId: user.id,
          questionIndex: qIdx,
          customPrompt: customQuestionDraft.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTeacherError(data.error || "لێکۆڵینەوە بۆ پرسیارەکەت سەرکەوتوو نەبوو.");
        return;
      }
      if (data.lesson && onLessonUpdated) {
        onLessonUpdated(data.lesson);
      }
      setEditingQuestionIdx(null);
      setCustomQuestionDraft("");
    } catch {
      setTeacherError("هەڵەی تۆڕ لە لێکۆڵینەوەی پرسیار.");
    } finally {
      setTeacherBusyAction(null);
    }
  };

  const handlePublishLesson = async () => {
    setTeacherError("");
    setTeacherBusyAction("publish");
    try {
      const res = await fetch(`/api/lessons/${lesson.id}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teacherId: user.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTeacherError(data.error || "بڵاوکردنەوەی وانە سەرکەوتوو نەبوو.");
        return;
      }
      if (data.lesson && onLessonUpdated) {
        onLessonUpdated(data.lesson);
      }
    } catch {
      setTeacherError("هەڵەی تۆڕ لە بڵاوکردنەوەی وانە.");
    } finally {
      setTeacherBusyAction(null);
    }
  };

  const handleDeleteLesson = async () => {
    setTeacherError("");
    setTeacherBusyAction("delete");
    try {
      const res = await fetch(
        `/api/lessons/${lesson.id}?teacherId=${encodeURIComponent(user.id)}`,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ teacherId: user.id }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setTeacherError(data.error || "سڕینەوەی وانە سەرکەوتوو نەبوو.");
        return;
      }
      if (onLessonDeleted) {
        onLessonDeleted(lesson.id);
      } else {
        onBack();
      }
    } catch {
      setTeacherError("هەڵەی تۆڕ لە سڕینەوەی وانە.");
    } finally {
      setTeacherBusyAction(null);
    }
  };

  const isDraft = lesson.status === "draft";
  const myAttempts = lesson.questions
    .map((q) => myAttemptsMap.get(q.index))
    .filter((a): a is QuestionAttempt => Boolean(a));
  const correctCount = myAttempts.filter((a) => a.isCorrect).length;
  const totalTimeSpent = myAttempts.reduce((acc, a) => acc + a.timeSpentSeconds, 0);

  return (
    <div className="space-y-4">
      {/* Top Action Strip */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] px-3 -mr-2 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-100 flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
          <span>هەموو وانەکان</span>
        </button>

        <div className="text-xs text-slate-500 font-mono tabular-nums">
          {stage === "question" && currentQuestion ? (
            <span dir="ltr" className="inline-block">
              {currentQuestion.index + 1}/{lesson.questions.length}
            </span>
          ) : (
            `${lesson.questions.length} پرسیار`
          )}
        </div>
      </div>

      {/* TEACHER LESSON STUDIO CONTROLS */}
      {isTeacher && (
        <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-slate-500">
                {isDraft
                  ? "وانەی ڕەشنووس · شاراوەیە لە قوتابییان تا بڵاودەکرێتەوە"
                  : "وانەی بڵاوکراوە · کراوەیە بۆ قوتابییان"}
              </div>
              <h3 className="text-sm font-bold text-slate-900 mt-0.5">
                کۆنتڕۆڵی پێداچوونەوە و نوێکردنەوەی مامۆستا
              </h3>
            </div>

            <div className="flex items-center gap-2">
              {isDraft && (
                <button
                  type="button"
                  disabled={teacherBusyAction !== null}
                  onClick={handlePublishLesson}
                  className="min-h-[42px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  {teacherBusyAction === "publish" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>بڵاوکردنەوەی وانە</span>
                </button>
              )}

              {!confirmDelete ? (
                <button
                  type="button"
                  disabled={teacherBusyAction !== null}
                  onClick={() => setConfirmDelete(true)}
                  className="min-h-[42px] px-3 rounded-xl border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>سڕینەوە</span>
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={teacherBusyAction !== null}
                    onClick={handleDeleteLesson}
                    className="min-h-[40px] px-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                  >
                    {teacherBusyAction === "delete"
                      ? "دەسڕدرێتەوە..."
                      : "دڵنیای لە سڕینەوە؟"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[40px] px-2.5 rounded-xl bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
                  >
                    هەڵوەشاندنەوە
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-slate-100">
            <input
              type="text"
              value={rerollInstruction}
              onChange={(e) => setRerollInstruction(e.target.value)}
              placeholder="ڕێنمایی نوێکردنەوە (ئارەزوومەندانە: بۆ نموونە 'نموونەی ڕاستەقینەی ژیان بەکاربهێنە' یان 'پ٤ قورستر بکە')"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                disabled={teacherBusyAction !== null}
                onClick={() => handleReroll("lesson")}
                className="min-h-[44px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                {teacherBusyAction === "reroll_lesson" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>نوێکردنەوەی هەموو وانەکە</span>
              </button>
              <button
                type="button"
                disabled={teacherBusyAction !== null}
                onClick={() => handleReroll("all_questions")}
                className="min-h-[44px] px-4 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                {teacherBusyAction === "reroll_all_questions" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>نوێکردنەوەی هەر ٥ پرسیارەکە</span>
              </button>
            </div>
          </div>

          {teacherError && (
            <p className="text-xs font-medium text-red-600" role="alert">
              {teacherError}
            </p>
          )}
        </div>
      )}

      {/* OVERVIEW STAGE */}
      {stage === "overview" && (
        <div className="space-y-4">
          <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-sm space-y-5">
            <div>
              <div className="text-xs font-medium text-blue-700 mb-1">
                {lesson.topic}
              </div>
              <h2 className="text-xl font-bold text-slate-900 text-balance">
                {lesson.title}
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                ئامادەکراوە لەلایەن {lesson.createdBy} · ٥ پرسیاری پلەبەند (٣٠ چرکە تا ٣ خولەک)
              </p>
            </div>

            <div className="text-sm leading-relaxed text-slate-700 whitespace-pre-line">
              {lesson.overview}
            </div>

            {lesson.keyConcepts.length > 0 && (
              <div className="pt-4 border-t border-slate-100">
                <h3 className="text-xs font-semibold text-slate-900 mb-2.5">
                  چەمکە سەرەکییەکان
                </h3>
                <ul className="space-y-2">
                  {lesson.keyConcepts.map((concept, idx) => (
                    <li
                      key={idx}
                      className="text-sm text-slate-700 flex items-start gap-2.5"
                    >
                      <span
                        dir="ltr"
                        className="font-mono text-xs font-semibold text-blue-700 mt-0.5 inline-block"
                      >
                        0{idx + 1}.
                      </span>
                      <span>{concept}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Difficulty & Timer Curve Preview */}
            <div className="pt-4 border-t border-slate-100">
              <h3 className="text-xs font-semibold text-slate-900 mb-2.5">
                کاتی دیاریکراوی پرسیارەکان
              </h3>
              <div className="grid grid-cols-5 gap-2">
                {lesson.questions.map((q) => {
                  const done = myAttemptsMap.get(q.index);
                  return (
                    <div
                      key={q.index}
                      className="rounded-xl bg-slate-50 border border-slate-200/80 p-2 text-center"
                    >
                      <div className="text-[11px] font-semibold text-slate-500">
                        پ{q.index + 1}
                      </div>
                      <div
                        dir="ltr"
                        className="font-mono text-xs font-bold text-slate-900 mt-0.5 tabular-nums inline-block"
                      >
                        {formatSecondsClock(q.timeLimitSeconds)}
                      </div>
                      <div className="text-[10px] text-slate-500 truncate mt-0.5">
                        {done
                          ? done.status === "invalid_timeout"
                            ? "پووچەڵ"
                            : done.isCorrect
                            ? "ڕاست"
                            : "هەڵە"
                          : q.difficultyLabel}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {!isTeacher && (
              <div className="space-y-3 pt-1">
                <p className="text-xs text-slate-600">
                  سەرەتا وانەکە بخوێنەرەوە. هەر پرسیارێک بە شاراوەیی دەمێنێتەوە تا کاتێک{" "}
                  <span className="font-semibold text-slate-900">
                    دەستپێکردنی پرسیار
                  </span>{" "}
                  دادەگریت و کاتژمێرەکەی دەستپێدەکات.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setActiveIndex(firstUnansweredIdx >= 0 ? firstUnansweredIdx : 0);
                    setStage(allCompleted ? "summary" : "question");
                  }}
                  className="w-full min-h-[48px] rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  <span>
                    {allCompleted
                      ? "بینینی ئەنجام و شیکارییەکانی زیرەکی دەستکرد"
                      : myAttempts.length > 0
                      ? `بەردەوامبوون لە پرسیاری ${firstUnansweredIdx + 1}`
                      : "دەستپێکردنی تاقیکردنەوەی کاتدار"}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* TEACHER FULL 5-QUESTION EDITOR & CUSTOM QUESTION INPUT */}
          {isTeacher && (
            <div className="space-y-3">
              <div className="px-1 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">
                  پێداچوونەوە، نوێکردنەوە، یان نووسینی پرسیاری خۆت
                </h3>
                <span className="text-xs text-slate-500">٥ پرسیار</span>
              </div>

              {lesson.questions.map((q) => {
                const isEditingCustom = editingQuestionIdx === q.index;
                const isRerollingThis = teacherBusyAction === `reroll_q${q.index}`;
                const isResearchingCustom = teacherBusyAction === `custom_q${q.index}`;

                return (
                  <div
                    key={q.index}
                    className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                      <div className="text-xs font-semibold text-slate-700">
                        پرسیاری {q.index + 1} · {q.difficultyLabel} ·{" "}
                        <span
                          dir="ltr"
                          className="font-mono text-slate-900 inline-block"
                        >
                          {formatSecondsClock(q.timeLimitSeconds)}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={teacherBusyAction !== null}
                          onClick={() => handleReroll("single_question", q.index)}
                          className="min-h-[38px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-60 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {isRerollingThis ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="w-3.5 h-3.5" />
                          )}
                          <span>گۆڕینی پ{q.index + 1}</span>
                        </button>

                        <button
                          type="button"
                          disabled={teacherBusyAction !== null}
                          onClick={() => {
                            if (isEditingCustom) {
                              setEditingQuestionIdx(null);
                              setCustomQuestionDraft("");
                            } else {
                              setEditingQuestionIdx(q.index);
                              setCustomQuestionDraft("");
                            }
                          }}
                          className="min-h-[38px] px-3 rounded-xl bg-blue-50 hover:bg-blue-100 text-xs font-semibold text-blue-800 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <PencilLine className="w-3.5 h-3.5" />
                          <span>
                            {isEditingCustom ? "داخستن" : "نووسینی پرسیاری خۆت"}
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* Manual Custom Question Box */}
                    {isEditingCustom && (
                      <div className="rounded-2xl bg-blue-50/70 border border-blue-200 p-4 space-y-3">
                        <div className="text-xs font-semibold text-blue-950">
                          پرسیاری {q.index + 1} بە دەستی خۆت بنووسە — زیرەکی دەستکرد شیکاری هەنگاو بە هەنگاو لێکۆڵینەوەی بۆ دەکات، ٤ هەڵبژاردە و کاتەکەی دادەنێت و لە شوێنی خۆی دایدەنێت.
                        </div>
                        <textarea
                          rows={3}
                          value={customQuestionDraft}
                          onChange={(e) => setCustomQuestionDraft(e.target.value)}
                          placeholder="پرسیارەکەت لێرە بنووسە (بۆ نموونە: تەنێکی ٤ کگم بە تاودانی ٣ م/چ² دەجوڵێت، هێزی گشتی چەندە؟)"
                          className="w-full p-3 rounded-xl border border-blue-200 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                        <button
                          type="button"
                          disabled={teacherBusyAction !== null}
                          onClick={() => handleCustomQuestionSubmit(q.index)}
                          className="w-full sm:w-auto min-h-[42px] px-4 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                        >
                          {isResearchingCustom ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>لێکۆڵینەوەی زیرەکی دەستکرد و دانانی هەڵبژاردە...</span>
                            </>
                          ) : (
                            <>
                              <Sparkles className="w-3.5 h-3.5" />
                              <span>شیکارکردن و دانان لە پ{q.index + 1}</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}

                    <p className="text-sm font-semibold text-slate-900 leading-snug">
                      {q.prompt}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt, oIdx) => {
                        const isAns = oIdx === q.correctIndex;
                        return (
                          <div
                            key={oIdx}
                            className={`px-3.5 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                              isAns
                                ? "border-emerald-500 bg-emerald-50 text-emerald-950 font-semibold"
                                : "border-slate-200 bg-slate-50 text-slate-700"
                            }`}
                          >
                            <span>
                              <span className="font-bold ml-1.5">
                                {getOptionLetter(oIdx)}.
                              </span>
                              {opt}
                            </span>
                            {isAns && (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {q.solutionSteps && q.solutionSteps.length > 0 && (
                      <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-2">
                        <div className="text-xs font-bold text-slate-800">
                          شیکاری هەنگاو بە هەنگاوی لێکۆڵینەوەکراو
                        </div>
                        <div className="space-y-1.5">
                          {q.solutionSteps.map((st) => (
                            <div key={st.stepNumber} className="text-xs text-slate-600">
                              <span className="font-semibold text-slate-800">
                                هەنگاوی {st.stepNumber} ({st.title}):{" "}
                              </span>
                              {st.explanation}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* STUDENT QUESTION STAGE */}
      {stage === "question" && currentQuestion && !isTeacher && (
        <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-sm space-y-5">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="text-xs font-medium text-slate-600">
              پرسیاری {currentQuestion.index + 1} لە {lesson.questions.length}
              <span aria-hidden="true"> · </span>
              <span className="font-semibold text-slate-900">
                {currentQuestion.difficultyLabel}
              </span>
            </div>

            <div
              className={`flex items-center gap-1.5 font-mono text-sm font-bold tabular-nums ${
                currentAttempt?.status === "invalid_timeout" ||
                (revealed && !currentAttempt && secondsLeft <= 10)
                  ? "text-red-600"
                  : "text-slate-900"
              }`}
            >
              <Clock className="w-4 h-4" />
              <span dir="ltr" className="inline-block">
                {currentAttempt
                  ? formatDurationCompact(currentAttempt.timeSpentSeconds)
                  : formatSecondsClock(
                      revealed ? secondsLeft : currentQuestion.timeLimitSeconds
                    )}
              </span>
            </div>
          </div>

          {!revealed && !currentAttempt ? (
            <div className="py-8 px-4 text-center space-y-5">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-700 mx-auto flex items-center justify-center">
                <EyeOff className="w-6 h-6" />
              </div>
              <div className="space-y-1.5 max-w-sm mx-auto">
                <h3 className="text-lg font-bold text-slate-900">
                  پرسیاری {currentQuestion.index + 1} ئامادەیە
                </h3>
                <p className="text-sm text-slate-600">
                  ئاستی قورسی {currentQuestion.difficultyLevel}/٥ (
                  {currentQuestion.difficultyLabel}). تۆ{" "}
                  <span className="font-semibold text-slate-900">
                    {formatDurationCompact(currentQuestion.timeLimitSeconds)}
                  </span>{" "}
                  کاتت هەیە دوای داگرتنی دوگمەی دەستپێکردن. ئەگەر کات تەواو ببێت، ئەم پرسیارە پووچەڵ دەکرێتەوە.
                </p>
              </div>
              <button
                type="button"
                onClick={handleStartQuestion}
                className="w-full sm:w-auto sm:min-w-[220px] min-h-[48px] px-6 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4" />
                <span>دەستپێکردنی پرسیار</span>
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {!currentAttempt && (
                <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      secondsLeft <= 10 ? "bg-red-600" : "bg-blue-700"
                    }`}
                    style={{
                      width: `${Math.max(
                        0,
                        (secondsLeft / currentQuestion.timeLimitSeconds) * 100
                      )}%`,
                    }}
                  />
                </div>
              )}

              <h3 className="text-base sm:text-lg font-semibold text-slate-900 leading-snug">
                {currentQuestion.prompt}
              </h3>

              {currentAttempt?.status === "invalid_timeout" && (
                <div className="rounded-2xl bg-red-50 border border-red-200 p-4 flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="text-sm font-bold text-red-900">
                      کات تەواو بوو — پرسیارەکە پووچەڵ کرایەوە
                    </div>
                    <p className="text-xs text-red-800">
                      کاتی دیاریکراو ({formatDurationCompact(currentQuestion.timeLimitSeconds)}) پێش هەڵبژاردنی وەڵام کۆتایی هات. ئەم پرسیارە داخرا و وەک پووچەڵ تۆمار کرا. تکایە بچۆ بۆ پرسیاری داهاتوو.
                    </p>
                  </div>
                </div>
              )}

              <div className="space-y-2.5">
                {currentQuestion.options.map((opt, idx) => {
                  const letter = getOptionLetter(idx);
                  const isSelected = currentAttempt?.selectedOptionIndex === idx;
                  const isCorrectOpt = currentQuestion.correctIndex === idx;
                  const isLocked =
                    Boolean(currentAttempt) || submitting || secondsLeft <= 0;

                  let styleClass =
                    "border-slate-200 bg-white hover:border-blue-400 hover:bg-blue-50/40 text-slate-900";

                  if (currentAttempt) {
                    if (currentAttempt.status === "invalid_timeout") {
                      styleClass =
                        "border-slate-200 bg-slate-100 text-slate-400 opacity-75";
                    } else if (isCorrectOpt) {
                      styleClass =
                        "border-emerald-500 bg-emerald-50 text-emerald-950";
                    } else if (isSelected && !isCorrectOpt) {
                      styleClass = "border-red-500 bg-red-50 text-red-950";
                    } else {
                      styleClass = "border-slate-200 bg-slate-50 text-slate-500";
                    }
                  }

                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={isLocked}
                      onClick={() => handlePickOption(idx)}
                      className={`w-full min-h-[52px] px-4 py-3 rounded-2xl border text-right flex items-center justify-between gap-3 transition-colors ${
                        isLocked ? "cursor-default" : "cursor-pointer"
                      } ${styleClass}`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span className="text-xs font-bold mt-0.5 shrink-0">
                          {letter}.
                        </span>
                        <span className="text-sm font-medium leading-snug">
                          {opt}
                        </span>
                      </div>

                      {currentAttempt?.status === "answered" && isCorrectOpt && (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                      )}
                      {currentAttempt?.status === "answered" &&
                        isSelected &&
                        !isCorrectOpt && (
                          <XCircle className="w-5 h-5 text-red-600 shrink-0" />
                        )}
                    </button>
                  );
                })}
              </div>

              {submitting && (
                <div className="rounded-2xl bg-blue-50 border border-blue-200 p-4 flex items-center gap-3 text-sm text-blue-900">
                  <Loader2 className="w-5 h-5 animate-spin text-blue-700 shrink-0" />
                  <span>ئامادەکردنی شیکاری هەنگاو بە هەنگاو بە زیرەکی دەستکرد...</span>
                </div>
              )}

              {submitError && (
                <div className="rounded-2xl bg-red-50 border border-red-200 p-3.5 text-xs text-red-700">
                  {submitError}
                </div>
              )}

              {/* STEP-BY-STEP SOLUTION PANEL */}
              {currentAttempt?.status === "answered" &&
                currentAttempt.aiStepAnalysis && (
                  <div
                    className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${
                      currentAttempt.isCorrect
                        ? "bg-emerald-50/50 border-emerald-200"
                        : "bg-red-50/50 border-red-200"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                        <Sparkles
                          className={`w-4 h-4 shrink-0 ${
                            currentAttempt.isCorrect
                              ? "text-emerald-700"
                              : "text-red-700"
                          }`}
                        />
                        <span>
                          {currentAttempt.isCorrect
                            ? "پشتڕاستکردنەوەی هەنگاو بە هەنگاو"
                            : "هەڵە بوو — شیکاری هەنگاو بە هەنگاو"}
                        </span>
                      </div>
                      <span
                        className={`text-xs font-semibold ${
                          currentAttempt.isCorrect
                            ? "text-emerald-700"
                            : "text-red-700"
                        }`}
                      >
                        {currentAttempt.aiStepAnalysis.verdict}
                      </span>
                    </div>

                    <p className="text-sm text-slate-800 leading-relaxed">
                      {currentAttempt.aiStepAnalysis.summary}
                    </p>

                    <div className="space-y-2.5 pt-2 border-t border-slate-200/80">
                      {currentAttempt.aiStepAnalysis.steps.map((step) => (
                        <div key={step.stepNumber} className="space-y-0.5">
                          <div className="text-xs font-bold text-slate-900">
                            هەنگاوی {step.stepNumber}: {step.title}
                          </div>
                          <p className="text-xs text-slate-700 leading-relaxed">
                            {step.explanation}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="pt-2 border-t border-slate-200/80 text-xs text-slate-800">
                      <span className="font-semibold">پوختەی سەرەکی: </span>
                      {currentAttempt.aiStepAnalysis.keyTakeaway}
                    </div>
                  </div>
                )}

              {currentAttempt && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={handleGoNext}
                    className="w-full min-h-[48px] px-5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>
                      {activeIndex < lesson.questions.length - 1
                        ? "پرسیاری داهاتوو"
                        : "بینینی پوختەی وانە"}
                    </span>
                    <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* STUDENT SUMMARY STAGE */}
      {stage === "summary" && !isTeacher && (
        <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-sm space-y-5">
          <div>
            <div className="text-xs font-medium text-slate-500">
              وانەکە تەواو بوو ·{" "}
              <span dir="ltr" className="font-mono inline-block">
                {user.studentId}
              </span>
            </div>
            <h2 className="text-xl font-bold text-slate-900 mt-1">
              {lesson.title}
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4">
              <div className="text-xs text-slate-500">نمرەی کۆتایی</div>
              <div
                dir="ltr"
                className="text-2xl font-bold font-mono text-slate-900 mt-1 tabular-nums inline-block"
              >
                {correctCount} / {lesson.questions.length}
              </div>
            </div>
            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4">
              <div className="text-xs text-slate-500">کۆی کات</div>
              <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {formatDurationCompact(totalTimeSpent)}
              </div>
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {lesson.questions.map((q) => {
              const att = myAttemptsMap.get(q.index);
              return (
                <div
                  key={q.index}
                  className="py-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      پ{q.index + 1}. {q.difficultyLabel}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      {att ? (
                        <>
                          {att.status === "invalid_timeout"
                            ? "پووچەڵ (کات تەواو بوو)"
                            : att.isCorrect
                            ? "ڕاست"
                            : "هەڵە"}
                          {" · "}
                          {formatDurationCompact(att.timeSpentSeconds)} لە{" "}
                          {formatDurationCompact(q.timeLimitSeconds)}
                        </>
                      ) : (
                        "وەڵام نەدراوەتەوە"
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveIndex(q.index);
                      setRevealed(true);
                      setStage("question");
                    }}
                    className="min-h-[40px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    بینینی هەنگاوەکان
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
