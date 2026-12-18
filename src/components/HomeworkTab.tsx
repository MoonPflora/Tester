import React, { useState } from "react";
import {
  CheckCircle2,
  MessageSquareText,
  Plus,
  Send,
} from "lucide-react";
import type {
  HomeworkSubmission,
  PeerHomework,
  UserProfile,
} from "../types";

interface HomeworkTabProps {
  roomId: string;
  user: UserProfile;
  isTeacher: boolean;
  homeworks: PeerHomework[];
  submissions: HomeworkSubmission[];
  onRefreshRoom: () => Promise<void>;
}

export const HomeworkTab: React.FC<HomeworkTabProps> = ({
  roomId,
  user,
  isTeacher,
  homeworks,
  submissions,
  onRefreshRoom,
}) => {
  // Teacher create homework form
  const [showCreate, setShowCreate] = useState(false);
  const [hwTitle, setHwTitle] = useState("");
  const [topicX, setTopicX] = useState("");
  const [topicY, setTopicY] = useState("");
  const [teacherPrompt, setTeacherPrompt] = useState("");
  const [creatingHw, setCreatingHw] = useState(false);
  const [createError, setCreateError] = useState("");

  // Student question submission drafts keyed by homeworkId
  const [studentDrafts, setStudentDrafts] = useState<Record<string, string>>({});
  const [submittingHwId, setSubmittingHwId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string>("");

  // Teacher review drafts keyed by submissionId
  const [reviewAnswers, setReviewAnswers] = useState<Record<string, string>>({});
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [reviewStatuses, setReviewStatuses] = useState<
    Record<string, "approved" | "reviewed" | "needs_revision">
  >({});
  const [savingReviewId, setSavingReviewId] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState("");

  const handleCreateHomework = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topicX.trim() || !topicY.trim() || !teacherPrompt.trim()) {
      setCreateError("تکایە بابەتی X و بابەتی Y و ڕێنمایی پرسیارەکەت بنووسە.");
      return;
    }
    setCreateError("");
    setCreatingHw(true);
    try {
      const res = await fetch(`/api/rooms/${roomId}/homeworks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teacherId: user.id,
          title: hwTitle.trim(),
          topicX: topicX.trim(),
          topicY: topicY.trim(),
          teacherPrompt: teacherPrompt.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCreateError(data.error || "نەتوانرا ئەرکەکە دروست بکرێت.");
        return;
      }
      setHwTitle("");
      setTopicX("");
      setTopicY("");
      setTeacherPrompt("");
      setShowCreate(false);
      await onRefreshRoom();
    } catch {
      setCreateError("هەڵەی تۆڕ لە دروستکردنی ئەرکی ماڵەوە.");
    } finally {
      setCreatingHw(false);
    }
  };

  const handleStudentSubmit = async (homeworkId: string) => {
    const text = (studentDrafts[homeworkId] || "").trim();
    if (!text) {
      setSubmitError("پێش ناردن دەقی پرسیارەکەت بنووسە.");
      return;
    }
    setSubmitError("");
    setSubmittingHwId(homeworkId);
    try {
      const res = await fetch(`/api/homeworks/${homeworkId}/submissions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentUserId: user.id,
          studentId: user.studentId,
          studentName: user.name,
          studentQuestionText: text,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error || "ناردنی پرسیار سەرکەوتوو نەبوو.");
        return;
      }
      setStudentDrafts((prev) => ({ ...prev, [homeworkId]: "" }));
      await onRefreshRoom();
    } catch {
      setSubmitError("هەڵەی تۆڕ لە ناردنی پرسیار.");
    } finally {
      setSubmittingHwId(null);
    }
  };

  const handleTeacherReview = async (submissionId: string) => {
    const answerText = (reviewAnswers[submissionId] || "").trim();
    if (!answerText) {
      setReviewError("تکایە وەڵامی خۆت بۆ پرسیاری قوتابییەکە بنووسە.");
      return;
    }
    setReviewError("");
    setSavingReviewId(submissionId);
    try {
      const res = await fetch(`/api/submissions/${submissionId}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teacherId: user.id,
          answerText,
          feedbackNote: (reviewNotes[submissionId] || "").trim(),
          status: reviewStatuses[submissionId] || "approved",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setReviewError(data.error || "پاشەکەوتکردنی پێداچوونەوە سەرکەوتوو نەبوو.");
        return;
      }
      await onRefreshRoom();
    } catch {
      setReviewError("هەڵەی تۆڕ لە پاشەکەوتکردنی پێداچوونەوە.");
    } finally {
      setSavingReviewId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header & Teacher Create Button */}
      <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            ئەرکی پرسیارنووسی قوتابییان
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {isTeacher
              ? "داوا لە قوتابییان بکە پرسیار دەربارەی X و Y بنووسن، پاشان خۆت ڕاستەوخۆ پێداچوونەوە و وەڵامیان بدەرەوە."
              : "پرسیاری خۆت بنووسە کە بابەتی X و Y ببەستێتەوە بەیەکەوە بۆ ئەوەی مامۆستا خۆی وەڵامی بداتەوە."}
          </p>
        </div>

        {isTeacher && (
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="min-h-[44px] px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{showCreate ? "داخستن" : "ئەرکی نوێ"}</span>
          </button>
        )}
      </div>

      {/* Teacher Create Homework Form */}
      {isTeacher && showCreate && (
        <form
          onSubmit={handleCreateHomework}
          className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-4"
        >
          <h3 className="text-sm font-bold text-slate-900">
            دروستکردنی ئەرکی نووسینی پرسیار (پێداچوونەوەی ڕاستەوخۆی مامۆستا)
          </h3>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              ناونیشان (ئارەزوومەندانە)
            </label>
            <input
              type="text"
              value={hwTitle}
              onChange={(e) => setHwTitle(e.target.value)}
              placeholder="بۆ نموونە: ئەرکی پێکەوەبەستنی هەفتەی چوارەم"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                بابەتی X
              </label>
              <input
                type="text"
                value={topicX}
                onChange={(e) => setTopicX(e.target.value)}
                placeholder="بۆ نموونە: پاراستنی تەوژم"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                بابەتی Y
              </label>
              <input
                type="text"
                value={topicY}
                onChange={(e) => setTopicY(e.target.value)}
                placeholder="بۆ نموونە: پێکدادانی لاستیکی"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              پرسیار یان ڕێنمایی مامۆستا
            </label>
            <textarea
              rows={3}
              value={teacherPrompt}
              onChange={(e) => setTeacherPrompt(e.target.value)}
              placeholder="بۆ نموونە: پرسیارێکی نوێ دروست بکەن کە بابەتی X و بابەتی Y پێکەوە ببەستێتەوە و بەها دراوەکان ڕوون بکاتەوە."
              className="w-full p-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          {createError && (
            <p className="text-xs font-medium text-red-600">{createError}</p>
          )}

          <button
            type="submit"
            disabled={creatingHw}
            className="w-full min-h-[48px] rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
          >
            {creatingHw ? "بڵاودەکرێتەوە..." : "بڵاوکردنەوەی ئەرک"}
          </button>
        </form>
      )}

      {/* Empty State */}
      {homeworks.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center shadow-sm">
          <MessageSquareText className="w-7 h-7 text-slate-400 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-800">
            هێشتا هیچ ئەرکێکی پرسیارنووسی دانەنراوە
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {isTeacher
              ? 'دوگمەی "ئەرکی نوێ" لە سەرەوە دابگرە بۆ ئەوەی قوتابییان پرسیار لەسەر دوو بابەت دروست بکەن.'
              : "بەم زووانە مامۆستاکەت ئەرکێک لێرە دادەنێت."}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {homeworks.map((hw) => {
            const hwSubmissions = submissions.filter((s) => s.homeworkId === hw.id);
            const visibleSubmissions = isTeacher
              ? hwSubmissions
              : hwSubmissions.filter((s) => s.studentUserId === user.id);

            return (
              <div
                key={hw.id}
                className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-4"
              >
                <div className="space-y-1.5">
                  <div className="text-xs text-slate-500">
                    دانراوە لەلایەن {hw.createdByName}
                    <span aria-hidden="true"> · </span>
                    <span className="tabular-nums">
                      {hwSubmissions.length} ناردنی قوتابییان
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900">
                    {hw.title}
                  </h3>
                  <p className="text-sm text-slate-700 leading-relaxed">
                    {hw.teacherPrompt}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2 text-xs">
                      <span className="font-semibold text-slate-500">بابەتی X: </span>
                      <span className="font-semibold text-slate-900">{hw.topicX}</span>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2 text-xs">
                      <span className="font-semibold text-slate-500">بابەتی Y: </span>
                      <span className="font-semibold text-slate-900">{hw.topicY}</span>
                    </div>
                  </div>
                </div>

                {/* Student Question Composer */}
                {!isTeacher && (
                  <div className="pt-3 border-t border-slate-100 space-y-2.5">
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span className="font-semibold text-slate-800">
                        پرسیارەکەت بنووسە و بینێرە
                      </span>
                      <span dir="ltr" className="font-mono text-slate-500 inline-block">
                        {user.studentId}
                      </span>
                    </div>
                    <textarea
                      rows={3}
                      value={studentDrafts[hw.id] || ""}
                      onChange={(e) =>
                        setStudentDrafts((prev) => ({
                          ...prev,
                          [hw.id]: e.target.value,
                        }))
                      }
                      placeholder={`پرسیارەکەت بە نووسین دەربارەی "${hw.topicX}" و "${hw.topicY}" بنووسە...`}
                      className="w-full p-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    {submitError && (
                      <p className="text-xs text-red-600">{submitError}</p>
                    )}
                    <button
                      type="button"
                      disabled={submittingHwId === hw.id}
                      onClick={() => handleStudentSubmit(hw.id)}
                      className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>
                        {submittingHwId === hw.id
                          ? "دەنێردرێت..."
                          : "ناردنی پرسیار بۆ مامۆستا"}
                      </span>
                    </button>
                  </div>
                )}

                {/* Submissions & Teacher Review Thread (NO AI) */}
                {visibleSubmissions.length > 0 && (
                  <div className="pt-3 border-t border-slate-100 space-y-3">
                    <h4 className="text-xs font-semibold text-slate-500">
                      {isTeacher
                        ? `پرسیارە نێردراوەکانی قوتابییان (${visibleSubmissions.length})`
                        : "پرسیارە نێردراوەکانم"}
                    </h4>

                    {reviewError && isTeacher && (
                      <p className="text-xs text-red-600">{reviewError}</p>
                    )}

                    <div className="space-y-3">
                      {visibleSubmissions.map((sub) => (
                        <div
                          key={sub.id}
                          className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <div>
                              <span className="font-bold text-slate-900">
                                {sub.studentName}
                              </span>
                              <span aria-hidden="true"> · </span>
                              <span
                                dir="ltr"
                                className="font-mono font-medium text-slate-600 inline-block"
                              >
                                {sub.studentId}
                              </span>
                            </div>
                            <span
                              className={`font-semibold ${
                                sub.teacherReview
                                  ? "text-emerald-700"
                                  : "text-amber-700"
                              }`}
                            >
                              {sub.teacherReview
                                ? sub.teacherReview.status === "needs_revision"
                                  ? "پێویستی بە چاکسازییە"
                                  : "پێداچوونەوەی بۆ کرا"
                                : "چاوەڕێی مامۆستایە"}
                            </span>
                          </div>

                          <p className="text-sm text-slate-900 leading-relaxed whitespace-pre-wrap">
                            {sub.studentQuestionText}
                          </p>

                          {sub.teacherReview && (
                            <div className="rounded-xl bg-white border border-slate-200 p-3.5 space-y-1.5">
                              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>
                                  وەڵامی مامۆستا ({sub.teacherReview.teacherName})
                                </span>
                              </div>
                              <p className="text-sm text-slate-800 whitespace-pre-wrap">
                                {sub.teacherReview.answerText}
                              </p>
                              {sub.teacherReview.feedbackNote && (
                                <p className="text-xs text-slate-500 pt-1">
                                  تێبینی: {sub.teacherReview.feedbackNote}
                                </p>
                              )}
                            </div>
                          )}

                          {isTeacher && (
                            <div className="pt-2 border-t border-slate-200/70 space-y-2.5">
                              <textarea
                                rows={2}
                                value={
                                  reviewAnswers[sub.id] ??
                                  sub.teacherReview?.answerText ??
                                  ""
                                }
                                onChange={(e) =>
                                  setReviewAnswers((prev) => ({
                                    ...prev,
                                    [sub.id]: e.target.value,
                                  }))
                                }
                                placeholder="وەڵامی ڕاستەوخۆی خۆت بۆ پرسیاری قوتابییەکە بنووسە..."
                                className="w-full p-3 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                              />
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <input
                                  type="text"
                                  value={
                                    reviewNotes[sub.id] ??
                                    sub.teacherReview?.feedbackNote ??
                                    ""
                                  }
                                  onChange={(e) =>
                                    setReviewNotes((prev) => ({
                                      ...prev,
                                      [sub.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="تێبینی پێداچوونەوە (ئارەزوومەندانە)..."
                                  className="h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs text-slate-900"
                                />
                                <select
                                  value={
                                    reviewStatuses[sub.id] ??
                                    sub.teacherReview?.status ??
                                    "approved"
                                  }
                                  onChange={(e) =>
                                    setReviewStatuses((prev) => ({
                                      ...prev,
                                      [sub.id]: e.target.value as
                                        | "approved"
                                        | "reviewed"
                                        | "needs_revision",
                                    }))
                                  }
                                  className="h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-900"
                                >
                                  <option value="approved">پەسەندکرا و وەڵامدرایەوە</option>
                                  <option value="reviewed">پێداچوونەوەی بۆ کرا</option>
                                  <option value="needs_revision">پێویستی بە چاکسازی هەیە</option>
                                </select>
                              </div>
                              <button
                                type="button"
                                disabled={savingReviewId === sub.id}
                                onClick={() => handleTeacherReview(sub.id)}
                                className="min-h-[42px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                              >
                                {savingReviewId === sub.id
                                  ? "پاشەکەوت دەکرێت..."
                                  : sub.teacherReview
                                  ? "نوێکردنەوەی وەڵام و پێداچوونەوە"
                                  : "ناردنی وەڵامی مامۆستا"}
                              </button>
                            </div>
                          )}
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
  );
};
