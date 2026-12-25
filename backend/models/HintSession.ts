import mongoose, { Schema, Document, Types } from "mongoose";

export interface IHintSession extends Document {
  user: Types.ObjectId;
  problem: Types.ObjectId;
  hintsRevealed: number;
  createdAt: Date;
  updatedAt: Date;
}

const hintSessionSchema = new Schema<IHintSession>(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    problem: { type: Schema.Types.ObjectId, ref: "Problem", required: true },
    hintsRevealed: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

hintSessionSchema.index({ user: 1, problem: 1 }, { unique: true });

export const HintSession = mongoose.model<IHintSession>("HintSession", hintSessionSchema);