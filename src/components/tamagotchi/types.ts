export const SPRITE_SIZE = 16;

export type MonId = "koro" | "squish" | "wisp" | "bit" | "pip";

export type Pose = "idle" | "happy" | "hungry" | "tired" | "sleep" | "dead";

/** 16 strings of 16 characters: "#" is ink, "." is empty. */
export type Frame = string[];

export interface MonDef {
  id: MonId;
  name: string;
  blurb: string;
  /** idle/happy/hungry/tired/sleep need exactly 2 frames, dead exactly 1. */
  frames: Record<Pose, Frame[]>;
}
