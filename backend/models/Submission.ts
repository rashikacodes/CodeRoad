import mongoose, { Schema, Document, Types } from "mongoose";

export type SubmissionVerdict =
  | "pending"
  | "accepted"
  | "wrong_answer"
  | "runtime_error"
  | "time_limit_exceeded"
  | "memory_limit_exceeded"
  | "output_limit_exceeded"
  | "compile_error"
  | "internal_error";

export type TestCaseVerdict =
  | "accepted"
  | "wrong_answer"
  | "runtime_error"
  | "time_limit_exceeded"
  | "memory_limit_exceeded"
  | "output_limit_exceeded";

export interface ICaseResult {
  index: number;
  kind: "visible" | "hidden";
  passed: boolean;
  verdict: TestCaseVerdict;
  timeMs: number;
  exitCode?: number | null;
  stderr?: string;
  tag?: string;
  input?: string;
  expected?: string;
  actual?: string;
}

export interface ISubmission extends Document {
  user: Types.ObjectId;
  problem: Types.ObjectId;
  language: "cpp";
  code: string;
  mode: "run" | "submit";
  status: "queued" | "running" | "done";
  active: boolean;
  verdict: SubmissionVerdict;
  passedCount: number;
  totalCount: number;
  runtimeMs: number;
  hintsUsed: number;
  attempt?: number;
  failedTag?: string;
  compileOutput?: string;
  caseResults: ICaseResult[];
  startedAt?: Date;
  finishedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const caseResultSchema = new Schema<ICaseResult>(
  {
    index: { type: Number, required: true },
    kind: { type: String, enum: ["visible", "hidden"], required: true },
    passed: { type: Boolean, required: true },
    verdict: {
      type: String,
      enum: [
        "accepted",
        "wrong_answer",
        "runtime_error",
        "time_limit_exceeded",
        "memory_limit_exceeded",
        "output_limit_exceeded",
      ],
      required: true,
    },
    timeMs: { type: Number, required: true },
    exitCode: { type: Number },
    stderr: { type: String },
    tag: { type: String },
    input: { type: String },
    expected: { type: String },
    actual: { type: String },
  },
  { _id: false }
);

const submissionSchema = new Schema<ISubmission>(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    problem: { type: Schema.Types.ObjectId, ref: "Problem", required: true },
    language: { type: String, enum: ["cpp"], required: true },
    code: { type: String, required: true, maxlength: 65536 },
    mode: { type: String, enum: ["run", "submit"], required: true },
    status: {
      type: String,
      enum: ["queued", "running", "done"],
      default: "queued",
      required: true,
    },
    active: { type: Boolean, default: true, required: true },
    verdict: {
      type: String,
      enum: [
        "pending",
        "accepted",
        "wrong_answer",
        "runtime_error",
        "time_limit_exceeded",
        "memory_limit_exceeded",
        "output_limit_exceeded",
        "compile_error",
        "internal_error",
      ],
      default: "pending",
      required: true,
    },
    passedCount: { type: Number, default: 0 },
    totalCount: { type: Number, default: 0 },
    runtimeMs: { type: Number, default: 0 },
    hintsUsed: { type: Number, default: 0 },
    attempt: { type: Number },
    failedTag: { type: String },
    compileOutput: { type: String },
    caseResults: { type: [caseResultSchema], default: [] },
    startedAt: { type: Date },
    finishedAt: { type: Date },
  },
  { timestamps: true }
);

submissionSchema.index({ user: 1, problem: 1, createdAt: -1 });
submissionSchema.index({ status: 1, createdAt: 1 });
submissionSchema.index(
  { user: 1 },
  { unique: true, partialFilterExpression: { active: true } }
);

export const Submission = mongoose.model<ISubmission>(
  "Submission",
  submissionSchema
);
