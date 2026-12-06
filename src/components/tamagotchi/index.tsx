"use client";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Gamepad2, Moon, Sparkles, Utensils } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AWAY_MULTIPLIER,
  MAX_ACTIVE_GAP_MS,
  SHELLS,
  advance,
  ageMs,
  clean,
  createPet,
  cuddle,
  defaultSave,
  feed,
  formatAge,
  loadSave,
  play,
  poseFor,
  speechFor,
  toggleSleep,
  writeSave,
  type Pet,
  type SaveData,
  type ShellId,
} from "./game";
import { MONS, MON_BY_ID } from "./mons";
import { HEART, POOP, PixelCanvas, useReducedMotion } from "./pixel";
import type { MonId, Pose } from "./types";

type Screen = "title" | "select" | "play" | "memorial";

const SPRITE_SCALE = 10;

function MonSprite({
  mon,
  pose,
  frame,
  scale,
  bob = true,
}: {
  mon: MonId;
  pose: Pose;
  frame: number;
  scale: number;
  bob?: boolean;
}) {
  const frames = MON_BY_ID[mon].frames[pose];
  const rows = frames[frame % frames.length];
  const lift = bob && pose !== "dead" && frame % 2 === 1 ? scale : 0;
  return (
    <div style={{ transform: `translateY(${-lift}px)` }}>
      <PixelCanvas rows={rows} scale={scale} className="text-foreground" />
    </div>
  );
}

function Lcd({ children, onClick, label }: { children: React.ReactNode; onClick?: () => void; label?: string }) {
  const className =
    "relative flex h-[240px] w-[240px] flex-col items-center justify-center overflow-hidden rounded-md border-2 border-foreground/30 bg-muted font-mono text-foreground shadow-inner";
  if (!onClick) return <div className={className}>{children}</div>;
  return (
    <button type="button" onClick={onClick} aria-label={label} className={cn(className, "cursor-pointer")}>
      {children}
    </button>
  );
}

function Device({ shell, children }: { shell: ShellId; children: React.ReactNode }) {
  const colours = SHELLS.find((s) => s.id === shell) ?? SHELLS[0];
  return (
    <div
      className="rounded-[2.5rem] border-4 p-7 shadow-lg"
      style={{ backgroundColor: colours.body, borderColor: colours.edge }}
    >
      {children}
    </div>
  );
}

function StatBar({ label, value }: { label: string; value: number }) {
  const low = value < 30;
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-sm">
        <span>{label}</span>
        <span className="text-muted-foreground">
          {low ? "Low · " : ""}
          {Math.round(value)}%
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={Math.round(value)}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2 w-full overflow-hidden rounded bg-muted"
      >
        <div
          className={cn("h-full bg-foreground", low && "opacity-50")}
          style={{ width: `${value}%`, backgroundImage: low ? "repeating-linear-gradient(90deg, transparent 0 3px, hsl(var(--background)) 3px 5px)" : undefined }}
        />
      </div>
    </div>
  );
}

export function Tamagotchi() {
  const [save, setSave] = useState<SaveData | null>(null);
  const [screen, setScreen] = useState<Screen>("title");
  const [frame, setFrame] = useState(0);
  const [excited, setExcited] = useState(false);
  const [pick, setPick] = useState<MonId>("koro");
  const [name, setName] = useState(MON_BY_ID.koro.name);
  const [shell, setShell] = useState<ShellId>("stone");
  const reduced = useReducedMotion();
  const lastTick = useRef(0);
  const excitedTimer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    const loaded = loadSave();
    setSave(loaded);
    setShell(loaded.lastShell);
    if (loaded.pet && !loaded.pet.isAlive) setScreen("memorial");
    lastTick.current = Date.now();
  }, []);

  useEffect(() => {
    if (save) writeSave(save);
  }, [save]);

  const pet = save?.pet ?? null;
  const alive = !!pet?.isAlive;
  const watching = screen === "play" && alive;

  const updatePet = useCallback((fn: (p: Pet) => Pet) => {
    setSave((s) => (s?.pet ? { ...s, pet: { ...fn(s.pet), lastUpdated: Date.now() } } : s));
  }, []);

  // Game loop: real elapsed time, so throttled background timers can't skew decay.
  useEffect(() => {
    if (!watching) return;
    lastTick.current = Date.now();
    const id = setInterval(() => {
      const now = Date.now();
      const gap = now - lastTick.current;
      lastTick.current = now;
      const away = document.hidden || gap > MAX_ACTIVE_GAP_MS;
      setSave((s) => {
        if (!s?.pet) return s;
        const next = advance(s.pet, gap, away ? "away" : "active", now);
        const best = next.isAlive ? s.bestAgeMs : Math.max(s.bestAgeMs, ageMs(next, now));
        return { ...s, pet: next, bestAgeMs: best };
      });
      if (!reduced) setFrame((f) => (f + 1) % 2);
    }, 1000);
    return () => clearInterval(id);
  }, [watching, reduced]);

  useEffect(() => {
    if (screen === "play" && pet && !pet.isAlive) setScreen("memorial");
  }, [screen, pet]);

  const cheer = () => {
    setExcited(true);
    clearTimeout(excitedTimer.current);
    excitedTimer.current = setTimeout(() => setExcited(false), 1500);
  };

  const act = (fn: (p: Pet) => Pet) => {
    updatePet(fn);
    cheer();
  };

  const begin = () => {
    const created = createPet(pick, name, shell);
    setSave((s) => ({ ...(s ?? defaultSave()), pet: created, lastShell: shell }));
    setScreen("play");
  };

  const backToTitle = () => {
    setSave((s) => (s ? { ...s, pet: null } : s));
    setScreen("title");
  };

  if (!save) return <div className="h-[420px]" aria-hidden />;

  const previewMon = pet?.mon ?? pick;

  if (screen === "title") {
    return (
      <div className="flex flex-col items-center gap-6">
        <Device shell={pet?.shell ?? shell}>
          <Lcd>
            <p className="absolute top-5 text-sm font-bold tracking-[0.3em]">TAMAGOTCHI</p>
            <MonSprite mon={previewMon} pose="idle" frame={frame} scale={SPRITE_SCALE} />
            <p className="absolute bottom-4 animate-pulse text-xs motion-reduce:animate-none">v2 · pick a friend</p>
          </Lcd>
        </Device>
        <TitleFrameTicker enabled={!reduced} setFrame={setFrame} />
        <div className="flex gap-2">
          {alive && (
            <Button variant="outline" onClick={() => setScreen("play")}>
              Continue with {pet?.name}
            </Button>
          )}
          <Button onClick={() => setScreen("select")}>{alive ? "New game" : "Start game"}</Button>
        </div>
        {save.bestAgeMs > 0 && (
          <p className="text-xs text-muted-foreground">Best: {formatAge(save.bestAgeMs)}</p>
        )}
      </div>
    );
  }

  if (screen === "select") {
    const def = MON_BY_ID[pick];
    return (
      <div className="flex w-full max-w-sm flex-col items-center gap-5">
        <Device shell={shell}>
          <Lcd>
            <MonSprite mon={pick} pose="idle" frame={frame} scale={SPRITE_SCALE} />
            <p className="absolute bottom-3 px-3 text-center text-xs">{def.blurb}</p>
          </Lcd>
        </Device>
        <TitleFrameTicker enabled={!reduced} setFrame={setFrame} />

        <div role="radiogroup" aria-label="Choose your friend" className="grid w-full grid-cols-5 gap-2">
          {MONS.map((m) => (
            <button
              key={m.id}
              role="radio"
              aria-checked={pick === m.id}
              onClick={() => {
                setPick(m.id);
                setName(m.name);
              }}
              className={cn(
                "flex flex-col items-center gap-1 rounded-md border p-2 text-xs transition-colors hover:bg-accent",
                pick === m.id && "border-foreground bg-accent",
              )}
            >
              <PixelCanvas rows={m.frames.idle[0]} scale={3} className="text-foreground" />
              {m.name}
            </button>
          ))}
        </div>

        <div role="radiogroup" aria-label="Shell colour" className="flex flex-wrap justify-center gap-3">
          {SHELLS.map((s) => (
            <button
              key={s.id}
              role="radio"
              aria-checked={shell === s.id}
              aria-label={s.label}
              title={s.label}
              onClick={() => setShell(s.id)}
              className={cn(
                "h-8 w-8 rounded-full border-2 transition-transform hover:scale-110",
                shell === s.id ? "ring-2 ring-foreground ring-offset-2 ring-offset-background" : "",
              )}
              style={{ backgroundColor: s.body, borderColor: s.edge }}
            />
          ))}
        </div>
        <p className="-mt-3 text-xs text-muted-foreground">{SHELLS.find((s) => s.id === shell)?.label}</p>

        <label className="flex w-full items-center gap-3 text-sm">
          Name
          <input
            value={name}
            maxLength={12}
            onChange={(e) => setName(e.target.value)}
            className="h-9 flex-1 rounded-md border border-input bg-background px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        </label>

        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setScreen("title")}>
            Back
          </Button>
          <Button onClick={begin}>Begin</Button>
        </div>
      </div>
    );
  }

  if (screen === "memorial" && pet) {
    return (
      <div className="flex flex-col items-center gap-6">
        <Device shell={pet.shell}>
          <Lcd>
            <p className="absolute top-5 text-sm font-bold">GAME OVER</p>
            <MonSprite mon={pet.mon} pose="dead" frame={0} scale={SPRITE_SCALE} bob={false} />
            <p className="absolute bottom-4 text-center text-xs">
              {pet.name} lived {formatAge(ageMs(pet))}
            </p>
          </Lcd>
        </Device>
        <p className="text-xs text-muted-foreground">Best: {formatAge(save.bestAgeMs)}</p>
        <Button onClick={backToTitle}>Back to title</Button>
      </div>
    );
  }

  if (!pet) return null;

  const pose = poseFor(pet, excited);

  return (
    <div className="flex w-full max-w-sm flex-col items-center gap-6">
      <Device shell={pet.shell}>
        <Lcd onClick={() => act(cuddle)} label={`Pet ${pet.name}`}>
          <p aria-live="polite" className="absolute top-3 text-xs">
            {speechFor(pet)}
          </p>
          <MonSprite mon={pet.mon} pose={pose} frame={frame} scale={SPRITE_SCALE} />
          <div className="absolute bottom-3 left-3 flex gap-1">
            {Array.from({ length: pet.poop }).map((_, i) => (
              <PixelCanvas key={i} rows={POOP} scale={3} className="text-foreground" />
            ))}
          </div>
          {excited && (
            <div className="absolute right-4 top-8 animate-bounce motion-reduce:animate-none">
              <PixelCanvas rows={HEART} scale={3} className="text-foreground" />
            </div>
          )}
        </Lcd>

        <div className="mt-6 flex justify-between gap-2">
          <ActionButton label="Feed" onClick={() => act(feed)} disabled={pet.isSleeping}>
            <Utensils className="h-5 w-5" />
          </ActionButton>
          <ActionButton label="Play" onClick={() => act(play)} disabled={pet.isSleeping || pet.energy < 10}>
            <Gamepad2 className="h-5 w-5" />
          </ActionButton>
          <ActionButton label={pet.isSleeping ? "Wake" : "Sleep"} onClick={() => updatePet(toggleSleep)}>
            <Moon className="h-5 w-5" />
          </ActionButton>
          <ActionButton label="Clean" onClick={() => act(clean)} disabled={pet.isSleeping || pet.poop === 0}>
            <Sparkles className="h-5 w-5" />
          </ActionButton>
        </div>
      </Device>

      <div className="w-full space-y-4 rounded-xl border bg-card p-6 text-card-foreground">
        <div className="flex items-baseline justify-between border-b pb-2">
          <h3 className="text-lg font-bold">{pet.name}</h3>
          <span className="text-xs text-muted-foreground">
            Age {formatAge(ageMs(pet))} · Best {formatAge(Math.max(save.bestAgeMs, ageMs(pet)))}
          </span>
        </div>
        <StatBar label="Hunger" value={pet.hunger} />
        <StatBar label="Happiness" value={pet.happiness} />
        <StatBar label="Energy" value={pet.energy} />
        <p className="text-xs text-muted-foreground">
          While you&apos;re away it ages about {Math.round(1 / AWAY_MULTIPLIER)}× slower and never starves.
        </p>
      </div>
    </div>
  );
}

function ActionButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Button
      variant="outline"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="h-14 w-14 rounded-full border-b-4 bg-background/80 backdrop-blur"
    >
      {children}
    </Button>
  );
}

/** Drives the 2-frame idle loop on screens that have no game tick. */
function TitleFrameTicker({ enabled, setFrame }: { enabled: boolean; setFrame: (fn: (f: number) => number) => void }) {
  useEffect(() => {
    if (!enabled) return;
    const id = setInterval(() => setFrame((f) => (f + 1) % 2), 700);
    return () => clearInterval(id);
  }, [enabled, setFrame]);
  return null;
}
