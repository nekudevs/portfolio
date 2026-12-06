import type { MonDef, MonId } from "../types";
import { bit } from "./bit";
import { koro } from "./koro";
import { pip } from "./pip";
import { squish } from "./squish";
import { wisp } from "./wisp";

export const MONS: MonDef[] = [koro, squish, wisp, bit, pip];

export const MON_BY_ID = Object.fromEntries(MONS.map((m) => [m.id, m])) as Record<MonId, MonDef>;
