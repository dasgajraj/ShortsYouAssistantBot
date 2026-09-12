import mongoose from 'mongoose';

const ShortSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    telegramId: {
      type: Number,
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      default: 'Untitled Short',
    },
    sourceUrl: {
      type: String,
      default: null,
    },
    status: {
      type: String,
      enum: ['pending', 'processing', 'ready', 'approved', 'rejected'],
      default: 'pending',
      index: true,
    },
    videoPath: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

export const Short = mongoose.model('Short', ShortSchema);

