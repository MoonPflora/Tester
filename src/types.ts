export interface UserProfile {
  id: string;
  studentId: string;
  name: string;
  email: string;
  avatarInitials: string;
  photoUrl?: string;
  onboardingCompleted?: boolean;
}

export interface RoomMember {
  userId: string;
  studentId: string;
  name: string;
  email: string;
  role: 'teacher' | 'student';
  joinedAt: number;
}

export interface Room {
  id: string;
  subject: string;
  title: string;
  teacherId: string;
  teacherName: string;
  teacherEmail: string;
  createdAt: number;
  members: RoomMember[];
}

export interface LessonQuestion {
  index: number;
  prompt: string;
  options: string[];
  correctIndex: number;
  difficultyLevel: 1 | 2 | 3 | 4 | 5;
  difficultyLabel: string;
  timeLimitSeconds: number; // 30 to 180 seconds
  solutionSteps?: AISolutionStep[];
}

export interface Lesson {
  id: string;
  roomId: string;
  topic: string;
  title: string;
  overview: string;
  keyConcepts: string[];
  questions: LessonQuestion[];
  status?: 'draft' | 'published';
  createdAt: number;
  createdBy: string;
}

export interface AISolutionStep {
  stepNumber: number;
  title: string;
  explanation: string;
}

export interface AIStepAnalysis {
  verdict: string;
  summary: string;
  steps: AISolutionStep[];
  keyTakeaway: string;
}

export interface QuestionAttempt {
  id: string;
  roomId: string;
  lessonId: string;
  questionIndex: number;
  studentUserId: string;
  studentId: string;
  studentName: string;
  status: 'answered' | 'invalid_timeout';
  selectedOptionIndex: number | null;
  isCorrect: boolean;
  timeSpentSeconds: number;
  timeLimitSeconds: number;
  aiStepAnalysis: AIStepAnalysis | null;
  answeredAt: number;
}

export interface PeerHomework {
  id: string;
  roomId: string;
  title: string;
  teacherPrompt: string;
  topicX: string;
  topicY: string;
  createdAt: number;
  createdByName: string;
}

export interface HomeworkTeacherReview {
  answerText: string;
  feedbackNote: string;
  status: 'approved' | 'needs_revision' | 'reviewed';
  reviewedAt: number;
  teacherName: string;
}

export interface HomeworkSubmission {
  id: string;
  homeworkId: string;
  roomId: string;
  studentUserId: string;
  studentId: string;
  studentName: string;
  studentQuestionText: string;
  submittedAt: number;
  teacherReview: HomeworkTeacherReview | null;
}

export interface RoomDetailsPayload {
  room: Room;
  lessons: Lesson[];
  attempts: QuestionAttempt[];
  homeworks: PeerHomework[];
  submissions: HomeworkSubmission[];
}
