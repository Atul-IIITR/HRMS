import { Schema, model, type Types, type Model } from 'mongoose';
import { toJSONOptions } from '../../utils/mongoose';

export interface HolidayDoc {
  _id: Types.ObjectId;
  name: string;
  /** UTC-midnight of the holiday's calendar date. */
  date: Date;
  createdAt: Date;
  updatedAt: Date;
}

const holidaySchema = new Schema<HolidayDoc, Model<HolidayDoc>>(
  {
    name: { type: String, required: true, trim: true },
    date: { type: Date, required: true, unique: true },
  },
  {
    timestamps: true,
    toJSON: toJSONOptions(),
  },
);

holidaySchema.index({ date: 1 }); // range scans for the leave engine (unique index also covers this)

export const Holiday = model<HolidayDoc>('Holiday', holidaySchema);
