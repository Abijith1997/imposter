import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  HelpCircle,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings2,
  ShieldAlert,
  Sparkles,
  Timer,
  Trash2,
  Users,
  Vote,
  X,
} from 'lucide-react';
import { KERALA_CATEGORIES, type Category, type WordItem } from './data/keralaWords';
import {
  fetchOnlineKeralaWords,
  loadCachedOnlinePack,
  type OnlinePack,
} from './services/onlineWords';

type Phase = 'lobby' | 'pass' | 'discuss' | 'vote' | 'result';

interface RoundState {
  category: Category;
  word: WordItem;
  imposterIndices: number[];
  starterIndex: number;
  currentPassIndex: number;
  currentVoteIndex: number;
  votes: Array<number | null>;
}

const DEFAULT_PLAYERS = ['Player 1', 'Player 2', 'Player 3', 'Player 4'];

const TIMER_OPTIONS = [
  { label: 'Off', seconds: 0 },
  { label: '1m', seconds: 60 },
  { label: '2m', seconds: 120 },
  { label: '3m', seconds: 180 },
  { label: '5m', seconds: 300 },
];

function loadSavedPlayers(): string[] {
  try {
    const raw = localStorage.getItem('kerala_imposter_players');
    if (!raw) return DEFAULT_PLAYERS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length >= 3) {
      return parsed.map((p) => String(p));
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_PLAYERS;
}

export default function App() {
  const [phase, setPhase] = useState<Phase>('lobby');
  const [players, setPlayers] = useState<string[]>(loadSavedPlayers);
  const [imposterCount, setImposterCount] = useState<number>(1);
  const [showMalayalam, setShowMalayalam] = useState<boolean>(true);
  const [giveImposterHint, setGiveImposterHint] = useState<boolean>(true);
  const [timerDuration, setTimerDuration] = useState<number>(120);
  const [customWordsRaw, setCustomWordsRaw] = useState<string>('');
  const [showCustomInput, setShowCustomInput] = useState<boolean>(false);
  const [useOnlineWords, setUseOnlineWords] = useState<boolean>(false);
  const [onlinePack, setOnlinePack] = useState<OnlinePack | null>(loadCachedOnlinePack);
  const [onlineLoading, setOnlineLoading] = useState<boolean>(false);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState<boolean>(false);

  const [usedWords, setUsedWords] = useState<Set<string>>(() => new Set());
  const [round, setRound] = useState<RoundState | null>(null);
  const [isHoldingReveal, setIsHoldingReveal] = useState<boolean>(false);
  const [hasPeekedCurrent, setHasPeekedCurrent] = useState<boolean>(false);

  const [secondsLeft, setSecondsLeft] = useState<number>(120);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);

  useEffect(() => {
    try {
      localStorage.setItem('kerala_imposter_players', JSON.stringify(players));
    } catch {
      // ignore storage errors
    }
  }, [players]);

  const maxImposters = Math.max(1, Math.min(3, Math.floor((players.length - 1) / 2)));

  useEffect(() => {
    if (imposterCount > maxImposters) {
      setImposterCount(maxImposters);
    }
  }, [imposterCount, maxImposters]);

  useEffect(() => {
    if (phase !== 'discuss' || !timerRunning || timerDuration === 0) return;
    if (secondsLeft <= 0) {
      setTimerRunning(false);
      return;
    }
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, timerRunning, secondsLeft, timerDuration]);

  const cleanPlayers = useMemo(
    () => players.map((name, i) => name.trim() || `Player ${i + 1}`),
    [players],
  );

  const customCategory: Category | null = useMemo(() => {
    const items = customWordsRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((word) => ({ word, ml: '', hint: 'Custom word' }));
    if (items.length === 0) return null;
    return {
      id: 'custom',
      name: 'Custom Words',
      mlName: 'കസ്റ്റം വാക്കുകൾ',
      emoji: '✨',
      accent: '#f5b942',
      words: items,
    };
  }, [customWordsRaw]);

  const availablePool = useMemo(() => {
    const cats = [...KERALA_CATEGORIES];
    if (customCategory) cats.push(customCategory);

    const pool: Array<{ category: Category; word: WordItem }> = [];
    const seen = new Set<string>();

    for (const category of cats) {
      for (const word of category.words) {
        const key = word.word.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          pool.push({ category, word });
        }
      }
      if (useOnlineWords && onlinePack?.byCategory[category.id]) {
        for (const word of onlinePack.byCategory[category.id]) {
          const key = word.word.toLowerCase();
          if (!seen.has(key)) {
            seen.add(key);
            pool.push({ category, word });
          }
        }
      }
    }
    return pool;
  }, [customCategory, useOnlineWords, onlinePack]);

  const onlineWordCount = useMemo(() => {
    if (!onlinePack) return 0;
    return Object.values(onlinePack.byCategory).reduce((sum, list) => sum + list.length, 0);
  }, [onlinePack]);

  const handleSyncOnlineWords = async () => {
    setOnlineLoading(true);
    setOnlineError(null);
    try {
      const pack = await fetchOnlineKeralaWords();
      setOnlinePack(pack);
    } catch {
      setOnlineError('Offline or unreachable — using local Kerala words.');
    } finally {
      setOnlineLoading(false);
    }
  };

  const handleToggleOnlineWords = () => {
    const next = !useOnlineWords;
    setUseOnlineWords(next);
    if (next && !onlinePack && !onlineLoading) {
      void handleSyncOnlineWords();
    }
  };

  const addPlayer = () => {
    if (players.length >= 16) return;
    setPlayers((prev) => [...prev, `Player ${prev.length + 1}`]);
  };

  const removePlayer = (idx: number) => {
    if (players.length <= 3) return;
    setPlayers((prev) => prev.filter((_, i) => i !== idx));
  };

  const updatePlayerName = (idx: number, val: string) => {
    setPlayers((prev) => prev.map((p, i) => (i === idx ? val : p)));
  };

  const startRound = () => {
    if (availablePool.length === 0) return;

    let candidates = availablePool.filter((item) => !usedWords.has(item.word.word));
    let nextUsed = new Set(usedWords);
    if (candidates.length === 0) {
      candidates = availablePool;
      nextUsed = new Set();
    }

    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    nextUsed.add(picked.word.word);
    setUsedWords(nextUsed);

    const indices = Array.from({ length: cleanPlayers.length }, (_, i) => i);
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    const imposterIndices = indices.slice(0, imposterCount);
    const starterIndex = Math.floor(Math.random() * cleanPlayers.length);

    setRound({
      category: picked.category,
      word: picked.word,
      imposterIndices,
      starterIndex,
      currentPassIndex: 0,
      currentVoteIndex: 0,
      votes: Array(cleanPlayers.length).fill(null),
    });
    setIsHoldingReveal(false);
    setHasPeekedCurrent(false);
    setSecondsLeft(timerDuration);
    setTimerRunning(timerDuration > 0);
    setPhase('pass');
  };

  const handleNextPass = () => {
    if (!round) return;
    setIsHoldingReveal(false);
    setHasPeekedCurrent(false);
    if (round.currentPassIndex + 1 < cleanPlayers.length) {
      setRound({ ...round, currentPassIndex: round.currentPassIndex + 1 });
    } else {
      setPhase('discuss');
    }
  };

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const isCurrentImposter =
    round !== null && round.imposterIndices.includes(round.currentPassIndex);

  return (
    <div className="app-shell">
      <header className="header-bar">
        <div className="brand">
          <div className="brand-badge">ആ</div>
          <div>
            <h1 className="brand-title">ആരാ Imposter?</h1>
            <div className="brand-sub">Kerala Party Edition</div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {phase !== 'lobby' && (
            <button
              className="icon-btn"
              onClick={() => setPhase('lobby')}
              aria-label="Back to Lobby"
              title="Back to Lobby"
            >
              <Settings2 size={19} />
            </button>
          )}
          <button
            className="icon-btn"
            onClick={() => setShowHelp(true)}
            aria-label="How to Play"
            title="How to Play"
          >
            <HelpCircle size={19} />
          </button>
        </div>
      </header>

      {phase === 'lobby' && (
        <>
          <section className="card">
            <div className="section-head">
              <span className="section-title">
                <Users size={15} /> Players ({players.length})
              </span>
              <button
                className="text-btn"
                onClick={addPlayer}
                disabled={players.length >= 16}
              >
                + Add Player
              </button>
            </div>
            <div className="players-list">
              {players.map((name, idx) => (
                <div className="player-row" key={idx}>
                  <span className="player-num">{idx + 1}</span>
                  <input
                    className="player-input"
                    value={name}
                    placeholder={`Player ${idx + 1}`}
                    maxLength={20}
                    onChange={(e) => updatePlayerName(idx, e.target.value)}
                  />
                  {players.length > 3 && (
                    <button
                      className="remove-btn"
                      onClick={() => removePlayer(idx)}
                      aria-label={`Remove ${name}`}
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <div className="stepper-row" style={{ paddingTop: 4 }}>
              <div>
                <div className="toggle-label">Imposters</div>
                <div className="toggle-desc">Max {maxImposters} for {players.length} players</div>
              </div>
              <div className="stepper">
                <button
                  className="stepper-btn"
                  disabled={imposterCount <= 1}
                  onClick={() => setImposterCount((c) => Math.max(1, c - 1))}
                >
                  −
                </button>
                <span className="stepper-val">{imposterCount}</span>
                <button
                  className="stepper-btn"
                  disabled={imposterCount >= maxImposters}
                  onClick={() => setImposterCount((c) => Math.min(maxImposters, c + 1))}
                >
                  +
                </button>
              </div>
            </div>
          </section>

          <section className="card">
            <span className="section-title">
              <Settings2 size={15} /> Game Rules
            </span>

            <div className="toggle-row">
              <div className="toggle-info">
                <span className="toggle-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Globe size={14} color="var(--gold)" /> Online Kerala Words
                </span>
                <span className="toggle-desc">
                  {onlineLoading
                    ? 'Fetching from Wikipedia...'
                    : onlineError
                      ? onlineError
                      : onlinePack
                        ? `${onlineWordCount} live Kerala words cached`
                        : 'Fetch extra food, places & movie words'}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {useOnlineWords && (
                  <button
                    className="icon-btn"
                    style={{ width: 32, height: 32, borderRadius: 10 }}
                    onClick={() => void handleSyncOnlineWords()}
                    disabled={onlineLoading}
                    aria-label="Refresh online words"
                    title="Refresh online words"
                  >
                    <RefreshCw size={14} />
                  </button>
                )}
                <button
                  className={`switch ${useOnlineWords ? 'on' : ''}`}
                  onClick={handleToggleOnlineWords}
                  aria-label="Toggle Online Kerala Words"
                >
                  <span className="switch-knob" />
                </button>
              </div>
            </div>

            <div className="toggle-row">
              <div className="toggle-info">
                <span className="toggle-label">Malayalam Script (മലയാളം)</span>
                <span className="toggle-desc">Show Malayalam alongside Manglish</span>
              </div>
              <button
                className={`switch ${showMalayalam ? 'on' : ''}`}
                onClick={() => setShowMalayalam((v) => !v)}
                aria-label="Toggle Malayalam Script"
              >
                <span className="switch-knob" />
              </button>
            </div>

            <div className="toggle-row">
              <div className="toggle-info">
                <span className="toggle-label">Imposter Clue Hint</span>
                <span className="toggle-desc">Give imposter category & subtle hint</span>
              </div>
              <button
                className={`switch ${giveImposterHint ? 'on' : ''}`}
                onClick={() => setGiveImposterHint((v) => !v)}
                aria-label="Toggle Imposter Hint"
              >
                <span className="switch-knob" />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span className="toggle-label">Discussion Timer</span>
              <div className="pill-group">
                {TIMER_OPTIONS.map((opt) => (
                  <button
                    key={opt.seconds}
                    className={`pill-btn ${timerDuration === opt.seconds ? 'active' : ''}`}
                    onClick={() => setTimerDuration(opt.seconds)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              className="text-btn"
              style={{ alignSelf: 'flex-start', paddingLeft: 0 }}
              onClick={() => setShowCustomInput((v) => !v)}
            >
              {showCustomInput ? '− Hide Custom Words' : '+ Add Custom Words'}
            </button>
            {showCustomInput && (
              <input
                className="player-row"
                style={{
                  width: '100%',
                  color: 'var(--text)',
                  fontSize: 14,
                  padding: '10px 12px',
                  outline: 'none',
                }}
                placeholder="Comma-separated (e.g. Chaya, Aluva, Mammootty)"
                value={customWordsRaw}
                onChange={(e) => setCustomWordsRaw(e.target.value)}
              />
            )}
          </section>

          <div className="sticky-footer">
            <button
              className="primary-btn"
              disabled={availablePool.length === 0}
              onClick={startRound}
            >
              <Play size={18} fill="currentColor" />
              Start Game ({availablePool.length} words)
            </button>
          </div>
        </>
      )}

      {phase === 'pass' && round && (
        <div className="stage-center">
          <div className="progress-dots">
            {cleanPlayers.map((_, idx) => (
              <span
                key={idx}
                className={`dot ${
                  idx < round.currentPassIndex
                    ? 'done'
                    : idx === round.currentPassIndex
                      ? 'current'
                      : ''
                }`}
              />
            ))}
          </div>

          <div
            className={`reveal-card ${
              isHoldingReveal
                ? isCurrentImposter
                  ? 'revealed-imposter'
                  : 'revealed-citizen'
                : ''
            }`}
            onPointerDown={() => {
              setIsHoldingReveal(true);
              setHasPeekedCurrent(true);
            }}
            onPointerUp={() => setIsHoldingReveal(false)}
            onPointerLeave={() => setIsHoldingReveal(false)}
            onPointerCancel={() => setIsHoldingReveal(false)}
            onContextMenu={(e) => e.preventDefault()}
          >
            {!isHoldingReveal ? (
              <>
                <span className="pass-label">
                  Pass Phone To ({round.currentPassIndex + 1}/{cleanPlayers.length})
                </span>
                <h2 className="player-hero">{cleanPlayers[round.currentPassIndex]}</h2>
                <div className="hold-pill">
                  <Eye size={18} />
                  Press &amp; Hold to Reveal
                </div>
                <span className="toggle-desc">
                  Make sure nobody else is peeking!
                </span>
              </>
            ) : isCurrentImposter ? (
              <>
                <ShieldAlert size={44} color="#f87171" />
                <h2 className="imposter-title">YOU ARE THE IMPOSTER</h2>
                <span className="toggle-desc" style={{ color: '#fecaca', maxWidth: 260 }}>
                  Blend in! Listen carefully to others&apos; clues and bluff your way out.
                </span>
                {giveImposterHint && (
                  <div className="word-badge" style={{ marginTop: 6 }}>
                    {round.category.emoji} {round.category.name} • Hint: {round.word.hint}
                  </div>
                )}
              </>
            ) : (
              <>
                <span className="word-badge">
                  {round.category.emoji} {round.category.name}
                </span>
                <h2 className="secret-word">{round.word.word}</h2>
                {showMalayalam && round.word.ml && (
                  <div className="secret-ml">{round.word.ml}</div>
                )}
                <span className="toggle-desc" style={{ maxWidth: 260 }}>
                  Give a subtle 1-word clue without making it too obvious for the Imposter.
                </span>
              </>
            )}
          </div>

          <button
            className="primary-btn"
            disabled={!hasPeekedCurrent}
            onClick={handleNextPass}
          >
            <EyeOff size={18} />
            {round.currentPassIndex + 1 < cleanPlayers.length
              ? 'Hide & Pass to Next Player'
              : 'All Seen — Start Discussion'}
          </button>
        </div>
      )}

      {phase === 'discuss' && round && (
        <div className="stage-center">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="starter-banner">
              <Sparkles size={22} color="#f5b942" />
              <div>
                <div className="toggle-desc" style={{ color: 'var(--gold)' }}>
                  First Clue Speaker
                </div>
                <div style={{ fontSize: 18, fontWeight: 800 }}>
                  {cleanPlayers[round.starterIndex]} starts!
                </div>
              </div>
            </div>

            {timerDuration > 0 && (
              <div className="timer-ring">
                <span className="section-title">
                  <Timer size={15} /> Discussion Timer
                </span>
                <div className={`timer-digits ${secondsLeft <= 15 ? 'urgent' : ''}`}>
                  {formatTime(secondsLeft)}
                </div>
                <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
                  <button
                    className="pill-btn active"
                    onClick={() => setTimerRunning((r) => !r)}
                    style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '10px 16px' }}
                  >
                    {timerRunning ? <Pause size={15} /> : <Play size={15} />}
                    {timerRunning ? 'Pause' : 'Resume'}
                  </button>
                  <button
                    className="pill-btn"
                    onClick={() => setSecondsLeft((s) => s + 30)}
                    style={{ padding: '10px 16px' }}
                  >
                    +30s
                  </button>
                </div>
              </div>
            )}

            <div className="card">
              <span className="section-title">Round Summary</span>
              <div className="toggle-desc" style={{ fontSize: 14, lineHeight: 1.5 }}>
                Category: <strong style={{ color: 'var(--text)' }}>{round.category.emoji} {round.category.name}</strong>
                <br />
                Imposters hidden: <strong style={{ color: 'var(--text)' }}>{round.imposterIndices.length}</strong>
                <br />
                Go around the circle giving one clue each, then debate who is bluffing!
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <button className="primary-btn" onClick={() => setPhase('vote')}>
              <Vote size={18} />
              Vote Who Is Imposter
            </button>
            <button className="secondary-btn" onClick={() => setPhase('result')}>
              Skip Vote &amp; Reveal Now
            </button>
          </div>
        </div>
      )}

      {phase === 'vote' && round && (
        <div className="stage-center">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="progress-dots">
              {cleanPlayers.map((_, idx) => (
                <span
                  key={idx}
                  className={`dot ${
                    idx < round.currentVoteIndex
                      ? 'done'
                      : idx === round.currentVoteIndex
                        ? 'current'
                        : ''
                  }`}
                />
              ))}
            </div>

            <div className="card">
              <span className="section-title">
                <Vote size={15} /> Secret Vote ({round.currentVoteIndex + 1}/{cleanPlayers.length})
              </span>
              <div style={{ fontSize: 20, fontWeight: 800 }}>
                {cleanPlayers[round.currentVoteIndex]}&apos;s Vote
              </div>
              <div className="toggle-desc" style={{ fontSize: 13 }}>
                Pass the phone to {cleanPlayers[round.currentVoteIndex]}. Tap who you think is the Imposter:
              </div>
              <div className="vote-grid">
                {cleanPlayers.map((name, idx) => {
                  if (idx === round.currentVoteIndex) return null;
                  const selected = round.votes[round.currentVoteIndex] === idx;
                  return (
                    <button
                      key={idx}
                      className={`vote-card ${selected ? 'selected' : ''}`}
                      onClick={() => {
                        const nextVotes = [...round.votes];
                        nextVotes[round.currentVoteIndex] = idx;
                        setRound({ ...round, votes: nextVotes });
                      }}
                    >
                      <span>{name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <button
            className="primary-btn"
            disabled={round.votes[round.currentVoteIndex] === null}
            onClick={() => {
              if (round.currentVoteIndex + 1 < cleanPlayers.length) {
                setRound({ ...round, currentVoteIndex: round.currentVoteIndex + 1 });
              } else {
                setPhase('result');
              }
            }}
          >
            {round.currentVoteIndex + 1 < cleanPlayers.length
              ? 'Lock Vote & Next Player'
              : 'Lock Final Vote & Reveal'}
          </button>
        </div>
      )}

      {phase === 'result' && round && (() => {
        const tally = Array(cleanPlayers.length).fill(0) as number[];
        let totalVotesCast = 0;
        for (const v of round.votes) {
          if (v !== null && v >= 0 && v < cleanPlayers.length) {
            tally[v] += 1;
            totalVotesCast += 1;
          }
        }
        const maxVotes = Math.max(...tally);
        const topIndices = maxVotes > 0
          ? tally.map((c, i) => (c === maxVotes ? i : -1)).filter((i) => i !== -1)
          : [];
        const eliminatedIndex = topIndices.length === 1 ? topIndices[0] : null;
        const isTie = topIndices.length > 1;
        const caughtImposter =
          eliminatedIndex !== null && round.imposterIndices.includes(eliminatedIndex);

        return (
          <div className="stage-center">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div
                className="card"
                style={{
                  textAlign: 'center',
                  alignItems: 'center',
                  padding: '24px 18px',
                  borderColor: caughtImposter ? 'var(--emerald)' : 'var(--gold)',
                }}
              >
                {totalVotesCast > 0 && (
                  <div
                    className="word-badge"
                    style={{
                      color: caughtImposter ? '#6ee7b7' : '#fca5a5',
                    }}
                  >
                    <CheckCircle2 size={14} />
                    {isTie
                      ? `Tie Vote (${topIndices.map((i) => cleanPlayers[i]).join(' & ')}) — No Elimination!`
                      : caughtImposter && eliminatedIndex !== null
                        ? `Citizens Caught ${cleanPlayers[eliminatedIndex]}!`
                        : eliminatedIndex !== null
                          ? `${cleanPlayers[eliminatedIndex]} was Innocent!`
                          : 'No Votes Cast'}
                  </div>
                )}

                <span className="pass-label" style={{ marginTop: 4 }}>
                  {round.imposterIndices.length > 1 ? 'The Imposters Were' : 'The Imposter Was'}
                </span>
                <h2 className="imposter-title" style={{ fontSize: 28 }}>
                  {round.imposterIndices.map((i) => cleanPlayers[i]).join(' & ')}
                </h2>

                <div
                  style={{
                    width: '100%',
                    height: 1,
                    background: 'var(--border)',
                    margin: '8px 0',
                  }}
                />

                <span className="pass-label">Secret Word</span>
                <div className="secret-word" style={{ fontSize: 26 }}>
                  {round.word.word}
                </div>
                {showMalayalam && round.word.ml && (
                  <div className="secret-ml">{round.word.ml}</div>
                )}
                <span className="word-badge">
                  {round.category.emoji} {round.category.name}
                </span>
              </div>

              {totalVotesCast > 0 && (
                <div className="card">
                  <span className="section-title">
                    <Vote size={15} /> Vote Breakdown
                  </span>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {cleanPlayers.map((name, idx) => {
                      const count = tally[idx];
                      const isImp = round.imposterIndices.includes(idx);
                      return (
                        <div
                          key={idx}
                          className="player-row"
                          style={{
                            justifyContent: 'space-between',
                            padding: '8px 12px',
                            borderColor: isImp ? 'rgba(239, 68, 68, 0.35)' : undefined,
                          }}
                        >
                          <span style={{ fontWeight: 700, fontSize: 14 }}>
                            {name} {isImp ? '🕵️' : ''}
                          </span>
                          <span
                            className="word-badge"
                            style={{
                              color: count > 0 ? 'var(--gold)' : 'var(--muted)',
                            }}
                          >
                            {count} {count === 1 ? 'vote' : 'votes'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button className="primary-btn" onClick={startRound}>
                <RotateCcw size={18} />
                Play Next Round
              </button>
              <button className="secondary-btn" onClick={() => setPhase('lobby')}>
                <Plus size={18} />
                Change Players / Settings
              </button>
            </div>
          </div>
        );
      })()}

      {showHelp && (
        <div className="modal-backdrop" onClick={() => setShowHelp(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="section-head">
              <strong style={{ fontSize: 18 }}>How to Play ആരാ Imposter?</strong>
              <button
                className="remove-btn"
                onClick={() => setShowHelp(false)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>
            <div className="toggle-desc" style={{ fontSize: 14, lineHeight: 1.6, color: 'var(--text)' }}>
              1. <strong>Pass the phone:</strong> Each player holds the card to secretly see the Kerala word — except the <strong>Imposter</strong>.
              <br />
              <br />
              2. <strong>Give clues:</strong> Starting with the chosen speaker, everyone says one word or short clue related to the secret word.
              <br />
              <br />
              3. <strong>Catch the Imposter:</strong> Debate who sounds suspicious and vote them out!
            </div>
            <button className="primary-btn" onClick={() => setShowHelp(false)}>
              Got It!
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
