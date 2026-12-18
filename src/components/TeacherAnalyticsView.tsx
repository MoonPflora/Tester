import React, { useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Users,
  XCircle,
} from "lucide-react";
import type { Lesson, QuestionAttempt, Room, UserProfile } from "../types";
import { formatDurationCompact, getOptionLetter } from "../utils/auth";

interface TeacherAnalyticsViewProps {
  room: Room;
  lessons: Lesson[];
  attempts: QuestionAttempt[];
  user: UserProfile;
  isTeacher: boolean;
}

export const TeacherAnalyticsView: React.FC<TeacherAnalyticsViewProps> = ({
  room,
  lessons,
  attempts,
  user,
  isTeacher,
}) => {
  const [selectedLessonId, setSelectedLessonId] = useState<string>(
    lessons[0]?.id || "all"
  );
  const [subTab, setSubTab] = useState<"class" | "students">("class");
  const [expandedStudentId, setExpandedStudentId] = useState<string | null>(null);

  const activeLesson =
    lessons.find((l) => l.id === selectedLessonId) || lessons[0] || null;

  const scopedAttempts = activeLesson
    ? attempts.filter((a) => a.lessonId === activeLesson.id)
    : attempts;

  // Student personal view if not teacher
  if (!isTeacher) {
    const myAttempts = scopedAttempts.filter((a) => a.studentUserId === user.id);
    const correct = myAttempts.filter((a) => a.isCorrect).length;
    const totalTime = myAttempts.reduce((acc, a) => acc + a.timeSpentSeconds, 0);
    const longest = myAttempts.reduce<QuestionAttempt | null>(
      (best, cur) =>
        !best || cur.timeSpentSeconds > best.timeSpentSeconds ? cur : best,
      null
    );

    return (
      <div className="space-y-4">
        <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-900">پێشکەوتنەکانم</h2>
              <p className="text-xs text-slate-500">
                ناسنامەی قوتابی:{" "}
                <span
                  dir="ltr"
                  className="font-mono font-semibold inline-block"
                >
                  {user.studentId}
                </span>
              </p>
            </div>
          </div>

          {lessons.length > 0 && (
            <select
              value={activeLesson?.id || ""}
              onChange={(e) => setSelectedLessonId(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm text-slate-900 bg-white"
            >
              {lessons.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title}
                </option>
              ))}
            </select>
          )}

          {!activeLesson ? (
            <p className="text-sm text-slate-500 py-4">
              هێشتا هیچ وانەیەک لەم پۆلەدا نییە.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3">
                  <div className="text-[11px] text-slate-500">نمرە</div>
                  <div
                    dir="ltr"
                    className="text-lg font-bold font-mono text-slate-900 tabular-nums mt-0.5 inline-block"
                  >
                    {correct}/{activeLesson.questions.length}
                  </div>
                </div>
                <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3">
                  <div className="text-[11px] text-slate-500">کۆی کات</div>
                  <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                    {formatDurationCompact(totalTime)}
                  </div>
                </div>
                <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3">
                  <div className="text-[11px] text-slate-500">درێژترین پرسیار</div>
                  <div className="text-lg font-bold font-mono text-slate-900 tabular-nums mt-0.5">
                    {longest ? `پ${longest.questionIndex + 1}` : "—"}
                  </div>
                </div>
              </div>

              <div className="divide-y divide-slate-100">
                {activeLesson.questions.map((q) => {
                  const att = myAttempts.find((a) => a.questionIndex === q.index);
                  return (
                    <div
                      key={q.index}
                      className="py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900">
                          پ{q.index + 1} · {q.difficultyLabel}
                        </div>
                        <div className="text-xs text-slate-500 tabular-nums">
                          {att
                            ? `${formatDurationCompact(att.timeSpentSeconds)} لە کۆی ${formatDurationCompact(q.timeLimitSeconds)}`
                            : `دەستی پێ نەکردووە · کاتی دیاریکراو ${formatDurationCompact(q.timeLimitSeconds)}`}
                        </div>
                      </div>
                      <div className="text-xs font-semibold shrink-0">
                        {!att ? (
                          <span className="text-slate-400">چاوەڕێ</span>
                        ) : att.status === "invalid_timeout" ? (
                          <span className="text-red-600">پووچەڵ (کات تەواوبوو)</span>
                        ) : att.isCorrect ? (
                          <span className="text-emerald-700">ڕاست</span>
                        ) : (
                          <span className="text-red-600">هەڵە</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  // TEACHER ANALYTICS VIEW
  if (lessons.length === 0) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200 p-6 text-center shadow-sm">
        <BarChart3 className="w-7 h-7 text-slate-400 mx-auto mb-2" />
        <h3 className="text-base font-bold text-slate-900">
          هێشتا هیچ شیکارییەکی وانە نییە
        </h3>
        <p className="text-sm text-slate-600 mt-1">
          لە بەشی وانەکان وانەیەکی زیرەکی دەستکرد دروست بکە بۆ بینینی نمرەی پۆل و هەر قوتابییەک، کاتی پرسیارەکان و پرسیارە قورسەکان.
        </p>
      </div>
    );
  }

  const studentsInRoom = room.members.filter((m) => m.role === "student");

  const studentMap = new Map<
    string,
    {
      userId: string;
      studentId: string;
      name: string;
      attempts: QuestionAttempt[];
    }
  >();

  for (const m of studentsInRoom) {
    studentMap.set(m.userId, {
      userId: m.userId,
      studentId: m.studentId,
      name: m.name,
      attempts: [],
    });
  }
  for (const att of scopedAttempts) {
    const existing = studentMap.get(att.studentUserId);
    if (existing) {
      existing.attempts.push(att);
    } else {
      studentMap.set(att.studentUserId, {
        userId: att.studentUserId,
        studentId: att.studentId,
        name: att.studentName,
        attempts: [att],
      });
    }
  }

  const studentRows = Array.from(studentMap.values()).map((s) => {
    const correctCount = s.attempts.filter((a) => a.isCorrect).length;
    const wrongQuestions = s.attempts
      .filter((a) => a.status === "answered" && !a.isCorrect)
      .map((a) => `پ${a.questionIndex + 1}`);
    const invalidQuestions = s.attempts
      .filter((a) => a.status === "invalid_timeout")
      .map((a) => `پ${a.questionIndex + 1}`);
    const totalTime = s.attempts.reduce((sum, a) => sum + a.timeSpentSeconds, 0);
    const longestAttempt = s.attempts.reduce<QuestionAttempt | null>(
      (best, cur) =>
        !best || cur.timeSpentSeconds > best.timeSpentSeconds ? cur : best,
      null
    );
    const missedAttempts = s.attempts.filter(
      (a) => a.status === "invalid_timeout" || !a.isCorrect
    );
    const hardestAttempt =
      missedAttempts.length > 0
        ? missedAttempts.reduce((hardest, cur) => {
            const curScore =
              (cur.status === "invalid_timeout" ? 2 : 1) * 10 +
              cur.questionIndex +
              cur.timeSpentSeconds / Math.max(1, cur.timeLimitSeconds);
            const bestScore =
              (hardest.status === "invalid_timeout" ? 2 : 1) * 10 +
              hardest.questionIndex +
              hardest.timeSpentSeconds / Math.max(1, hardest.timeLimitSeconds);
            return curScore > bestScore ? cur : hardest;
          })
        : longestAttempt;

    return {
      ...s,
      correctCount,
      wrongQuestions,
      invalidQuestions,
      totalTime,
      longestAttempt,
      hardestAttempt,
    };
  });

  const activeStudents = studentRows.filter((s) => s.attempts.length > 0);
  const classAvgScore =
    activeStudents.length > 0
      ? (
          activeStudents.reduce((sum, s) => sum + s.correctCount, 0) /
          activeStudents.length
        ).toFixed(1)
      : "0.0";
  const classAvgTime =
    activeStudents.length > 0
      ? Math.round(
          activeStudents.reduce((sum, s) => sum + s.totalTime, 0) /
            activeStudents.length
        )
      : 0;

  const questionStats = (activeLesson?.questions || []).map((q) => {
    const qAttempts = scopedAttempts.filter((a) => a.questionIndex === q.index);
    const total = qAttempts.length;
    const correct = qAttempts.filter((a) => a.isCorrect).length;
    const wrong = qAttempts.filter(
      (a) => a.status === "answered" && !a.isCorrect
    ).length;
    const invalid = qAttempts.filter(
      (a) => a.status === "invalid_timeout"
    ).length;
    const avgTime =
      total > 0
        ? Math.round(
            qAttempts.reduce((sum, a) => sum + a.timeSpentSeconds, 0) / total
          )
        : 0;
    const missRate = total > 0 ? (wrong + invalid) / total : 0;
    const accuracyPct = total > 0 ? Math.round((correct / total) * 100) : 0;

    return {
      question: q,
      total,
      correct,
      wrong,
      invalid,
      avgTime,
      missRate,
      accuracyPct,
    };
  });

  const questionsWithData = questionStats.filter((s) => s.total > 0);
  const hardestQuestion =
    questionsWithData.length > 0
      ? questionsWithData.reduce((hardest, cur) =>
          cur.missRate > hardest.missRate ? cur : hardest
        )
      : null;
  const longestTimeQuestion =
    questionsWithData.length > 0
      ? questionsWithData.reduce((longest, cur) =>
          cur.avgTime > longest.avgTime ? cur : longest
        )
      : null;

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              شیکاری کارایی مامۆستا
            </h2>
            <p className="text-xs text-slate-500">
              نمرەکان، کاتی وەڵامدانەوە، هەڵەکان و پرسیارە پووچەڵکراوەکان بەهۆی کاتەوە
            </p>
          </div>
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl shrink-0">
            <button
              type="button"
              onClick={() => setSubTab("class")}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                subTab === "class"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600"
              }`}
            >
              ئاماری پۆل
            </button>
            <button
              type="button"
              onClick={() => setSubTab("students")}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                subTab === "students"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600"
              }`}
            >
              بۆ هەر قوتابییەک ({studentRows.length})
            </button>
          </div>
        </div>

        <div>
          <label
            htmlFor="analytics-lesson-select"
            className="block text-[11px] font-medium text-slate-500 mb-1"
          >
            شیکارکردنی وانەی
          </label>
          <select
            id="analytics-lesson-select"
            value={activeLesson?.id || ""}
            onChange={(e) => setSelectedLessonId(e.target.value)}
            className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-medium text-slate-900 bg-white"
          >
            {lessons.map((l) => (
              <option key={l.id} value={l.id}>
                {l.title} ({l.topic})
              </option>
            ))}
          </select>
        </div>
      </div>

      {subTab === "class" ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">بەشداربووان</div>
              <div
                dir="ltr"
                className="text-2xl font-bold font-mono text-slate-900 mt-1 tabular-nums inline-block"
              >
                {activeStudents.length}
                <span className="text-sm font-normal text-slate-400">
                  /{studentRows.length}
                </span>
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">تێکڕای نمرە</div>
              <div
                dir="ltr"
                className="text-2xl font-bold font-mono text-slate-900 mt-1 tabular-nums inline-block"
              >
                {classAvgScore}
                <span className="text-sm font-normal text-slate-400">
                  /{activeLesson?.questions.length || 5}
                </span>
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">تێکڕای کاتی وانە</div>
              <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {formatDurationCompact(classAvgTime)}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">پووچەڵکراو (کات)</div>
              <div className="text-2xl font-bold font-mono text-red-600 mt-1 tabular-nums">
                {scopedAttempts.filter((a) => a.status === "invalid_timeout").length}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-red-700">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>قورسترین پرسیار (پۆل)</span>
              </div>
              {hardestQuestion ? (
                <>
                  <div className="text-base font-bold text-slate-900">
                    پ{hardestQuestion.question.index + 1} ·{" "}
                    {hardestQuestion.question.difficultyLabel}
                  </div>
                  <p className="text-xs text-slate-600 line-clamp-2">
                    {hardestQuestion.question.prompt}
                  </p>
                  <div className="text-xs text-slate-700 pt-1 tabular-nums">
                    {Math.round(hardestQuestion.missRate * 100)}% هەڵە/پووچەڵ ·{" "}
                    {hardestQuestion.accuracyPct}% دروستی
                  </div>
                </>
              ) : (
                <p className="text-xs text-slate-500">
                  چاوەڕێی ناردنی وەڵامی قوتابییانە.
                </p>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-700">
                <Clock className="w-4 h-4 shrink-0" />
                <span>درێژترین تێکڕای کات</span>
              </div>
              {longestTimeQuestion ? (
                <>
                  <div className="text-base font-bold text-slate-900">
                    پ{longestTimeQuestion.question.index + 1} ·{" "}
                    {longestTimeQuestion.question.difficultyLabel}
                  </div>
                  <p className="text-xs text-slate-600 line-clamp-2">
                    {longestTimeQuestion.question.prompt}
                  </p>
                  <div className="text-xs text-slate-700 pt-1 tabular-nums">
                    تێکڕا {formatDurationCompact(longestTimeQuestion.avgTime)} (سنوور{" "}
                    {formatDurationCompact(
                      longestTimeQuestion.question.timeLimitSeconds
                    )}
                    )
                  </div>
                </>
              ) : (
                <p className="text-xs text-slate-500">
                  چاوەڕێی ناردنی وەڵامی قوتابییانە.
                </p>
              )}
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-4">
            <h3 className="text-sm font-bold text-slate-900">
              شیکاری هەر پرسیارێک لە ئاستی پۆلدا
            </h3>
            <div className="divide-y divide-slate-100">
              {questionStats.map((stat) => (
                <div key={stat.question.index} className="py-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900">
                        پ{stat.question.index + 1} · {stat.question.difficultyLabel}
                      </div>
                      <p className="text-xs text-slate-600 line-clamp-1 mt-0.5">
                        {stat.question.prompt}
                      </p>
                    </div>
                    <div className="text-left text-xs shrink-0 tabular-nums">
                      <div className="font-bold text-slate-900">
                        {stat.total > 0 ? `${stat.accuracyPct}% ڕاست` : "بێ داتا"}
                      </div>
                      <div className="text-slate-500">
                        تێکڕا {formatDurationCompact(stat.avgTime)} /{" "}
                        {formatDurationCompact(stat.question.timeLimitSeconds)}
                      </div>
                    </div>
                  </div>

                  <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden flex">
                    {stat.total > 0 && (
                      <>
                        <div
                          className="h-full bg-emerald-600"
                          style={{ width: `${(stat.correct / stat.total) * 100}%` }}
                        />
                        <div
                          className="h-full bg-amber-500"
                          style={{ width: `${(stat.wrong / stat.total) * 100}%` }}
                        />
                        <div
                          className="h-full bg-red-600"
                          style={{ width: `${(stat.invalid / stat.total) * 100}%` }}
                        />
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-3 text-[11px] text-slate-500 tabular-nums">
                    <span>{stat.correct} ڕاست</span>
                    <span aria-hidden="true">·</span>
                    <span>{stat.wrong} هەڵە</span>
                    <span aria-hidden="true">·</span>
                    <span>{stat.invalid} پووچەڵ بەهۆی کات</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* PER-STUDENT ANALYSIS */
        <div className="space-y-3">
          {studentRows.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-6 text-center">
              <Users className="w-6 h-6 text-slate-400 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-700">
                هێشتا هیچ قوتابییەک بەشداری ئەم پۆلەی نەکردووە.
              </p>
              <p className="text-xs text-slate-500 mt-1">
                کۆدی پۆل{" "}
                <span dir="ltr" className="font-mono font-semibold inline-block">
                  {room.id}
                </span>{" "}
                یان بەستەرەکەی هاوبەش بکە بۆ ئەوەی قوتابییان بێنە ژوورەوە.
              </p>
            </div>
          ) : (
            studentRows.map((stu) => {
              const isExpanded = expandedStudentId === stu.userId;
              return (
                <div
                  key={stu.userId}
                  className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedStudentId(isExpanded ? null : stu.userId)
                    }
                    className="w-full p-4 text-right flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900 truncate">
                          {stu.name}
                        </span>
                        <span
                          dir="ltr"
                          className="font-mono text-xs text-slate-500 shrink-0 inline-block"
                        >
                          {stu.studentId}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600 tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-semibold text-slate-900">
                          نمرە:{" "}
                          <span dir="ltr" className="font-mono inline-block">
                            {stu.correctCount}/{activeLesson?.questions.length || 5}
                          </span>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>کات: {formatDurationCompact(stu.totalTime)}</span>
                        {stu.longestAttempt && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              درێژترین: پ{stu.longestAttempt.questionIndex + 1} (
                              {formatDurationCompact(
                                stu.longestAttempt.timeSpentSeconds
                              )}
                              )
                            </span>
                          </>
                        )}
                        {stu.hardestAttempt && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              قورسترین: پ{stu.hardestAttempt.questionIndex + 1}
                            </span>
                          </>
                        )}
                      </div>
                      {(stu.wrongQuestions.length > 0 ||
                        stu.invalidQuestions.length > 0) && (
                        <div className="text-[11px] text-red-700 font-medium">
                          {stu.wrongQuestions.length > 0 &&
                            `هەڵەکان: ${stu.wrongQuestions.join("، ")}`}
                          {stu.wrongQuestions.length > 0 &&
                            stu.invalidQuestions.length > 0 &&
                            " · "}
                          {stu.invalidQuestions.length > 0 &&
                            `کات تەواوبوو (پووچەڵ): ${stu.invalidQuestions.join("، ")}`}
                        </div>
                      )}
                    </div>

                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                  </button>

                  {isExpanded && activeLesson && (
                    <div className="px-4 pb-4 pt-2 border-t border-slate-100 divide-y divide-slate-100">
                      {activeLesson.questions.map((q) => {
                        const att = stu.attempts.find(
                          (a) => a.questionIndex === q.index
                        );
                        return (
                          <div
                            key={q.index}
                            className="py-2.5 flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-800">
                                پ{q.index + 1} ({q.difficultyLabel})
                              </div>
                              <div className="text-slate-500 tabular-nums mt-0.5">
                                {att ? (
                                  <>
                                    کات: {formatDurationCompact(att.timeSpentSeconds)}{" "}
                                    / {formatDurationCompact(q.timeLimitSeconds)}
                                    {att.selectedOptionIndex !== null &&
                                      ` · هەڵبژێردراو: ${getOptionLetter(
                                        att.selectedOptionIndex
                                      )} (ڕاست: ${getOptionLetter(
                                        q.correctIndex
                                      )})`}
                                  </>
                                ) : (
                                  "هێشتا وەڵام نەدراوەتەوە"
                                )}
                              </div>
                            </div>
                            <div className="shrink-0 flex items-center gap-1 font-semibold">
                              {!att ? (
                                <span className="text-slate-400">چاوەڕێ</span>
                              ) : att.status === "invalid_timeout" ? (
                                <span className="text-red-600 inline-flex items-center gap-1">
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  پووچەڵ
                                </span>
                              ) : att.isCorrect ? (
                                <span className="text-emerald-700 inline-flex items-center gap-1">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  ڕاست
                                </span>
                              ) : (
                                <span className="text-red-600 inline-flex items-center gap-1">
                                  <XCircle className="w-3.5 h-3.5" />
                                  هەڵە
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
