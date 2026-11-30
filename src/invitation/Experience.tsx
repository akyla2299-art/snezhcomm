import { useEffect, useMemo, useRef, useState, type FormEvent, type PointerEvent } from "react";
import { Check, Copy, LockKeyhole, Mic, Play, RotateCcw } from "lucide-react";
import {
  CUISINES,
  PLANS,
  TIMES,
  VOICE_SCRIPT,
  cuisineById,
  planById,
  prettyDate,
  todayISO,
  wordOpens,
} from "@/invitation/copy";
import type { Mood, StageApi } from "@/invitation/stage";

type Step =
  | "cover"
  | "lock"
  | "ask"
  | "confirm"
  | "voice"
  | "when"
  | "kitchen"
  | "plan"
  | "finale";

type Choice = {
  date: string;
  time: string;
  cuisine: string;
  plan: string;
};

const STORAGE_KEY = "glava2-list";
const EMPTY: Choice = { date: "", time: "", cuisine: "", plan: "" };

const MOOD: Record<Step, Mood> = {
  cover: "shy",
  lock: "listen",
  ask: "hope",
  confirm: "surprise",
  voice: "listen",
  when: "think",
  kitchen: "joy",
  plan: "hope",
  finale: "joy",
};

const PETALS = [
  { left: "6%", delay: "0s", duration: "13s" },
  { left: "18%", delay: "2s", duration: "15s" },
  { left: "31%", delay: "5s", duration: "12s" },
  { left: "47%", delay: "1s", duration: "16s" },
  { left: "63%", delay: "4s", duration: "14s" },
  { left: "74%", delay: "7s", duration: "13s" },
  { left: "86%", delay: "3s", duration: "15s" },
  { left: "93%", delay: "8s", duration: "12s" },
];

function loadChoice(): Choice | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Choice;
    if (!parsed || typeof parsed !== "object") return null;
    return { ...EMPTY, ...parsed };
  } catch {
    return null;
  }
}

export function Experience() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<StageApi | null>(null);
  const moodRef = useRef<Mood>("shy");
  const finaleRef = useRef(false);
  const arenaRef = useRef<HTMLDivElement>(null);
  const fleeLock = useRef(false);
  const audioRef = useRef<HTMLAudioElement>(null);

  const [step, setStep] = useState<Step>("cover");
  const [choice, setChoice] = useState<Choice>(EMPTY);
  const [saved, setSaved] = useState(false);
  const [word, setWord] = useState("");
  const [wordMiss, setWordMiss] = useState(0);
  const [shake, setShake] = useState(0);
  const [escapes, setEscapes] = useState(0);
  const [noPos, setNoPos] = useState({ x: 74, y: 76 });
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [copied, setCopied] = useState(false);
  const [whenMiss, setWhenMiss] = useState(false);

  const today = useMemo(() => todayISO(), []);

  useEffect(() => {
    const existing = loadChoice();
    if (existing?.date) setSaved(true);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let dead = false;
    let dispose = () => {};
    void import("@/invitation/stage").then(({ mountStage }) => {
      if (dead) return;
      const api = mountStage(canvas);
      stageRef.current = api;
      api.setMood(moodRef.current);
      api.setFinale(finaleRef.current);
      dispose = () => api.dispose();
    });
    return () => {
      dead = true;
      dispose();
      stageRef.current = null;
    };
  }, []);

  useEffect(() => {
    const mood = MOOD[step];
    moodRef.current = mood;
    finaleRef.current = step === "finale";
    stageRef.current?.setMood(mood);
    stageRef.current?.setFinale(step === "finale");
  }, [step]);

  useEffect(() => {
    if (step === "cover" || step === "lock") return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(choice));
  }, [choice, step]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onTime = () => {
      if (!audio.duration) return;
      setProgress(audio.currentTime / audio.duration);
    };
    const onEnd = () => {
      setPlaying(false);
      setProgress(0);
    };
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("ended", onEnd);
    return () => {
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("ended", onEnd);
    };
  }, []);

  function go(next: Step) {
    setStep(next);
    stageRef.current?.pulse();
  }

  function flee(event: PointerEvent<HTMLButtonElement>) {
    if (fleeLock.current) return;
    fleeLock.current = true;
    const arena = arenaRef.current;
    const rect = arena?.getBoundingClientRect();
    const px = rect ? ((event.clientX - rect.left) / rect.width) * 100 : 50;
    const py = rect ? ((event.clientY - rect.top) / rect.height) * 100 : 50;
    let x = 70;
    let y = 70;
    for (let i = 0; i < 10; i += 1) {
      x = 14 + Math.random() * 72;
      y = 16 + Math.random() * 68;
      if (Math.hypot(x - px, y - py) > 26) break;
    }
    setNoPos({ x, y });
    setEscapes((count) => count + 1);
    stageRef.current?.pulse();
    window.setTimeout(() => {
      fleeLock.current = false;
    }, 340);
  }

  function submitWord(event: FormEvent) {
    event.preventDefault();
    if (wordOpens(word)) {
      go("ask");
      return;
    }
    setWordMiss((count) => count + 1);
    setShake((value) => value + 1);
  }

  function confirmWhen() {
    if (!choice.date || !choice.time) {
      setWhenMiss(true);
      setShake((value) => value + 1);
      return;
    }
    go("kitchen");
  }

  async function copyAnswer() {
    const cuisine = cuisineById(choice.cuisine);
    const plan = planById(choice.plan);
    const text = [
      "Глава 2. Чистый лист.",
      "Я сказала да.",
      "",
      `Когда: ${prettyDate(choice.date)}, ${choice.time}`,
      `Кухня: ${cuisine?.title.toLowerCase() ?? "—"}`,
      `После: ${plan?.title.toLowerCase() ?? "—"}`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  function restart() {
    window.localStorage.removeItem(STORAGE_KEY);
    setChoice(EMPTY);
    setSaved(false);
    setWord("");
    setWordMiss(0);
    setEscapes(0);
    setNoPos({ x: 74, y: 76 });
    setPlaying(false);
    setProgress(0);
    setCopied(false);
    audioRef.current?.pause();
    setStep("cover");
  }

  async function toggleVoice() {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
      return;
    }
    try {
      await audio.play();
      setPlaying(true);
      stageRef.current?.pulse();
    } catch {
      setPlaying(false);
    }
  }

  const noScale = Math.max(0.46, 1 - escapes * 0.07);
  const cuisine = cuisineById(choice.cuisine);
  const plan = planById(choice.plan);
  const farDate = choice.date.startsWith("204") || Number(choice.date.slice(0, 4)) > new Date().getFullYear() + 2;

  return (
    <main className="relative min-h-dvh overflow-hidden bg-paper text-ink">
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        {PETALS.map((petal) => (
          <span
            key={petal.left}
            className="petal"
            style={{
              left: petal.left,
              animationDelay: petal.delay,
              animationDuration: petal.duration,
            }}
          />
        ))}
      </div>

      <div className="relative mx-auto grid min-h-dvh max-w-6xl lg:grid-cols-[minmax(0,1.05fr)_minmax(22rem,0.95fr)]">
        <section
          className={`relative ${step === "finale" ? "h-[62dvh]" : "h-80"} lg:sticky lg:top-0 lg:h-dvh`}
        >
          <canvas ref={canvasRef} className="h-full w-full" aria-label="Снежок и Серёжа" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-paper to-transparent lg:h-24" />
        </section>

        <section className="relative flex flex-col px-6 pb-12 pt-2 lg:px-12 lg:py-14">
          <header className="mb-6 flex items-center justify-between gap-4">
            <p className="font-display text-lg italic text-muted">для снежка</p>
            <StepMark step={step} />
          </header>

          <div key={step} className={`step-in flex flex-1 flex-col ${shake ? "" : ""}`}>
            {step === "cover" && (
              <div className="flex flex-1 flex-col">
                <p className="text-sm font-medium tracking-wide text-muted">привет, снежок</p>
                <h1 className="mt-4 font-display text-6xl leading-none font-medium sm:text-7xl">
                  Глава 2
                </h1>
                <p className="mt-2 font-display text-4xl leading-none italic text-rose-deep sm:text-5xl">
                  Чистый лист
                </p>
                <p className="mt-8 max-w-md text-base leading-relaxed text-ink">
                  Мы разошлись. Старые страницы пусть останутся там, где остались.
                  Хочу один вечер с чистого листа: ты выбираешь день, кухню и как его провести.
                  Я просто буду там.
                </p>
                <p className="mt-4 font-display text-xl italic text-muted">
                  не увядай, сакуры цвет в саду
                </p>
                <div className="mt-10 flex flex-col items-start gap-4">
                  <button type="button" className={primaryBtn} onClick={() => go("lock")}>
                    Открыть главу
                  </button>
                  {saved && (
                    <button
                      type="button"
                      className={quietBtn}
                      onClick={() => {
                        const existing = loadChoice();
                        if (existing) setChoice(existing);
                        setStep("finale");
                      }}
                    >
                      Ты уже ответила — открыть финал
                    </button>
                  )}
                </div>
              </div>
            )}

            {step === "lock" && (
              <form onSubmit={submitWord} className="flex flex-1 flex-col">
                <p className="flex items-center gap-2 text-sm text-muted">
                  <LockKeyhole className="size-4" aria-hidden />
                  глава закрыта словом
                </p>
                <h2 className="mt-4 font-display text-5xl leading-none font-medium">
                  Одно слово
                </h2>
                <p className="mt-5 max-w-sm leading-relaxed">
                  Подсказка: как я зову тебя, когда без пафоса и тепло.
                </p>
                <label className="mt-8 block">
                  <span className="sr-only">Слово</span>
                  <input
                    value={word}
                    onChange={(event) => setWord(event.target.value)}
                    autoCapitalize="off"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder="слово"
                    className={`w-full border-b border-line bg-transparent py-3 font-display text-4xl italic outline-none placeholder:text-line focus:border-rose-deep ${
                      wordMiss > 0 ? "shake" : ""
                    }`}
                    key={shake}
                  />
                </label>
                <p className="mt-3 min-h-6 text-sm text-rose-deep" role="status">
                  {wordMiss === 0
                    ? ""
                    : wordMiss < 3
                      ? "не то. ты его знаешь."
                      : "ещё ближе: снег — и ты."}
                </p>
                <button type="submit" className={`${primaryBtn} mt-8 self-start`}>
                  Открыть
                </button>
              </form>
            )}

            {step === "ask" && (
              <div className="flex flex-1 flex-col">
                <h2 className="font-display text-5xl leading-none font-medium">
                  Хочешь встретиться?
                </h2>
                <p className="mt-4 max-w-sm leading-relaxed">
                  Не «когда-нибудь». Ресторан, стол на двоих, и вечер, который начнём заново.
                </p>
                <div ref={arenaRef} className="relative mt-4 h-56 overflow-hidden">
                  <p className="max-w-[14rem] font-display text-2xl italic text-muted">
                    {escapes === 0
                      ? "кнопка «нет» предупреждена."
                      : escapes < 3
                        ? "ну пожалуйста."
                        : escapes < 6
                          ? "она тоже не хочет отказывать."
                          : "ладно. она уже сдалась."}
                  </p>
                  <button
                    type="button"
                    onPointerEnter={flee}
                    onPointerDown={flee}
                    className="absolute min-h-11 rounded-full border border-line bg-sheet px-5 py-2 text-sm font-medium text-ink"
                    style={{
                      left: `${noPos.x}%`,
                      top: `${noPos.y}%`,
                      transform: `translate(-50%, -50%) scale(${noScale})`,
                      touchAction: "none",
                    }}
                  >
                    Нет
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => go("confirm")}
                  className="relative mt-2 grid h-32 w-32 place-items-center self-start"
                  aria-label="Да"
                >
                  <svg viewBox="0 0 100 90" className="absolute inset-0 h-full w-full fill-rose-deep" aria-hidden>
                    <path d="M50 84C18 62 6 46 6 30 6 16 16 6 30 6c8 0 15 4 20 12C55 10 62 6 70 6c14 0 24 10 24 24 0 16-12 32-44 54z" />
                  </svg>
                  <span className="relative font-display text-4xl text-paper">Да</span>
                </button>
              </div>
            )}

            {step === "confirm" && (
              <div className="flex flex-1 flex-col">
                <h2 className="font-display text-5xl leading-tight font-medium">
                  Подожди.
                  <span className="mt-2 block italic text-rose-deep">ты правда сказала да?</span>
                </h2>
                <p className="mt-5 max-w-sm leading-relaxed">
                  Я думал, «нет» всё-таки убежит быстрее. Если это не случайный тап — скажи ещё раз.
                </p>
                <button type="button" className={`${primaryBtn} mt-10 self-start`} onClick={() => go("voice")}>
                  Да, да, да
                </button>
              </div>
            )}

            {step === "voice" && (
              <div className="flex flex-1 flex-col">
                <p className="flex items-center gap-2 text-sm text-muted">
                  <Mic className="size-4" aria-hidden />
                  тебе оставили голосовое
                </p>
                <h2 className="mt-4 font-display text-5xl leading-none font-medium">Послушай</h2>
                <p className="mt-4 text-muted">Включи звук — и слушай.</p>
                <audio ref={audioRef} src="/voice-note.mp3" preload="auto" />
                <div className="mt-8 rounded-3xl border border-line bg-sheet p-5">
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => void toggleVoice()}
                      className="grid size-14 place-items-center rounded-full bg-rose-deep text-paper"
                      aria-label={playing ? "Пауза" : "Слушать"}
                    >
                      {playing ? (
                        <span className="wave flex h-5 items-end gap-1" aria-hidden>
                          <span style={{ animationDelay: "0s" }} />
                          <span style={{ animationDelay: "0.15s" }} />
                          <span style={{ animationDelay: "0.3s" }} />
                        </span>
                      ) : (
                        <Play className="size-5 fill-paper text-paper" aria-hidden />
                      )}
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="h-1.5 overflow-hidden rounded-full bg-line">
                        <div
                          className="h-full bg-rose-deep"
                          style={{ width: `${Math.round(progress * 100)}%` }}
                        />
                      </div>
                      <p className="mt-2 text-sm text-muted">{playing ? "слушаешь" : "нажми, это я"}</p>
                    </div>
                  </div>
                  <p className="mt-5 text-sm leading-relaxed text-ink">{VOICE_SCRIPT}</p>
                </div>
                <button type="button" className={`${primaryBtn} mt-8 self-start`} onClick={() => go("when")}>
                  Дальше
                </button>
              </div>
            )}

            {step === "when" && (
              <div key={shake} className={`flex flex-1 flex-col ${whenMiss ? "shake" : ""}`}>
                <h2 className="font-display text-5xl leading-none font-medium">Когда ты свободна?</h2>
                <p className="mt-4 max-w-sm leading-relaxed">
                  День и время. Если поставишь очень далёкий год — я всё равно дождусь. Но можно ближе.
                </p>
                <label className="mt-8 block text-sm text-muted">
                  Дата
                  <input
                    type="date"
                    min={today}
                    value={choice.date}
                    onChange={(event) => {
                      setWhenMiss(false);
                      setChoice((current) => ({ ...current, date: event.target.value }));
                      stageRef.current?.pulse();
                    }}
                    className="mt-2 w-full rounded-2xl border border-line bg-sheet px-4 py-3 text-base text-ink outline-none focus:border-rose-deep"
                  />
                </label>
                <p className="mt-6 text-sm text-muted">Время</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {TIMES.map((time) => {
                    const on = choice.time === time;
                    return (
                      <button
                        key={time}
                        type="button"
                        onClick={() => {
                          setWhenMiss(false);
                          setChoice((current) => ({ ...current, time }));
                          stageRef.current?.pulse();
                        }}
                        className={`min-h-11 rounded-full border px-4 text-sm ${
                          on ? "border-rose-deep bg-rose-deep text-paper" : "border-line bg-sheet text-ink"
                        }`}
                      >
                        {time}
                      </button>
                    );
                  })}
                </div>
                {farDate && choice.date && (
                  <p className="mt-4 text-sm text-rose-deep">даже до этого года. но лист не обидится, если ближе.</p>
                )}
                {whenMiss && <p className="mt-4 text-sm text-rose-deep">сначала день и время.</p>}
                <button type="button" className={`${primaryBtn} mt-8 self-start`} onClick={confirmWhen}>
                  Это наш вечер
                </button>
              </div>
            )}

            {step === "kitchen" && (
              <div className="flex flex-1 flex-col">
                <h2 className="font-display text-5xl leading-none font-medium">Какая кухня?</h2>
                <p className="mt-4 max-w-sm leading-relaxed">
                  Ресторан найду я. Тебе — только вид кухни.
                </p>
                <ul className="mt-6 flex flex-col gap-2">
                  {CUISINES.map((item, index) => {
                    const on = choice.cuisine === item.id;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setChoice((current) => ({ ...current, cuisine: item.id }));
                            stageRef.current?.pulse();
                          }}
                          className={`flex w-full items-baseline gap-4 rounded-2xl border px-4 py-3 text-left ${
                            on ? "border-rose-deep bg-sheet" : "border-line bg-sheet/40"
                          }`}
                        >
                          <span className="font-display text-lg text-rose-deep">
                            {String(index + 1).padStart(2, "0")}
                          </span>
                          <span>
                            <span className="block font-medium">{item.title}</span>
                            <span className="block text-sm text-muted">{item.note}</span>
                          </span>
                          {on && <Check className="ml-auto size-4 text-rose-deep" aria-hidden />}
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <button
                  type="button"
                  disabled={!choice.cuisine}
                  className={`${primaryBtn} mt-8 self-start`}
                  onClick={() => go("plan")}
                >
                  Дальше
                </button>
              </div>
            )}

            {step === "plan" && (
              <div className="flex flex-1 flex-col">
                <p className="text-sm tracking-wide text-muted">развлечения</p>
                <h2 className="mt-3 font-display text-5xl leading-none font-medium">После ужина</h2>
                <p className="mt-4 max-w-sm leading-relaxed">
                  Этот кусок вечера я ещё допишу ближе к дню. Пока выбери настроение — я подстроюсь.
                </p>
                <ul className="mt-6 flex flex-col gap-2">
                  {PLANS.map((item) => {
                    const on = choice.plan === item.id;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setChoice((current) => ({ ...current, plan: item.id }));
                            stageRef.current?.pulse();
                          }}
                          className={`w-full rounded-2xl border px-4 py-4 text-left ${
                            on ? "border-rose-deep bg-sheet" : "border-line bg-sheet/40"
                          }`}
                        >
                          <span className="flex items-center justify-between gap-3">
                            <span className="font-medium">{item.title}</span>
                            {on && <Check className="size-4 shrink-0 text-rose-deep" aria-hidden />}
                          </span>
                          <span className="mt-1 block text-sm text-muted">{item.note}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <button
                  type="button"
                  disabled={!choice.plan}
                  className={`${primaryBtn} mt-8 self-start`}
                  onClick={() => go("finale")}
                >
                  Всё, я сказала
                </button>
              </div>
            )}

            {step === "finale" && (
              <div className="flex flex-1 flex-col">
                <h2 className="font-display text-6xl leading-none font-medium sm:text-7xl">
                  буду ждать тебя
                </h2>
                <p className="mt-6 max-w-sm font-display text-2xl leading-snug italic">
                  {prettyDate(choice.date) || "в тот день"}, в {choice.time || "тот час"}. приеду за тобой.
                </p>
                <dl className="mt-8 grid gap-3 text-sm">
                  <div className="flex justify-between gap-4 border-b border-line py-2">
                    <dt className="text-muted">кухня</dt>
                    <dd>{cuisine?.title ?? "—"}</dd>
                  </div>
                  <div className="flex justify-between gap-4 border-b border-line py-2">
                    <dt className="text-muted">после</dt>
                    <dd>{plan?.title ?? "—"}</dd>
                  </div>
                </dl>
                <p className="mt-6 max-w-sm text-sm leading-relaxed text-muted">
                  Глава 2. Первая строчка — твоё «да». Если день съедет, лист всё ещё чистый: можно выбрать заново.
                </p>
                <div className="mt-8 flex flex-col items-start gap-3">
                  <button type="button" className={primaryBtn} onClick={() => void copyAnswer()}>
                    {copied ? <Check className="mr-2 size-4" aria-hidden /> : <Copy className="mr-2 size-4" aria-hidden />}
                    {copied ? "Скопировано — отправь мне" : "Скопировать ответ"}
                  </button>
                  <button type="button" className={quietBtn} onClick={restart}>
                    <RotateCcw className="mr-2 size-4" aria-hidden />
                    Начать лист заново
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

const STEPS: Step[] = ["lock", "ask", "confirm", "voice", "when", "kitchen", "plan", "finale"];

function StepMark({ step }: { step: Step }) {
  const index = STEPS.indexOf(step);
  if (index < 0) return <span className="text-sm text-muted">чистый лист</span>;
  return (
    <p className="text-sm text-muted">
      <span className="font-display text-lg text-ink">{String(index + 1).padStart(2, "0")}</span>
      <span className="text-line"> / {String(STEPS.length).padStart(2, "0")}</span>
    </p>
  );
}

const primaryBtn =
  "inline-flex min-h-12 items-center justify-center rounded-full bg-ink px-6 text-sm font-semibold text-paper disabled:opacity-40";

const quietBtn = "inline-flex min-h-11 items-center text-sm text-muted";
