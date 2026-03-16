import { useState, useEffect, useCallback, useRef } from 'react';
import './App.css';

type Difficulty = { id: string; name: string; rows: number; cols: number; time: number; pairs: number };

const DIFFICULTIES: Record<string, Difficulty> = {
  easy: { id: 'easy', name: 'Easy', rows: 3, cols: 4, time: 90, pairs: 6 },
  medium: { id: 'medium', name: 'Medium', rows: 4, cols: 4, time: 120, pairs: 8 },
  hard: { id: 'hard', name: 'Hard', rows: 4, cols: 5, time: 150, pairs: 10 },
};

const FRUITS = ['🍎', '🍌', '🍊', '🍇', '🍍', '🍉', '🍓', '🍒', '🥝', '🥥'];

type Card = { id: number; fruit: string; isFlipped: boolean; isMatched: boolean };
type GameStatus = 'menu' | 'playing' | 'win' | 'lose' | 'tie';
type TurnTracker = 'player' | 'ai';

// For the AI to remember what cards it has seen
type MemoryItem = { index: number; fruit: string };

function App() {
  const [status, setStatus] = useState<GameStatus>('menu');
  const [difficulty, setDifficulty] = useState<Difficulty>(DIFFICULTIES.easy);
  const [cards, setCards] = useState<Card[]>([]);
  const [flippedIndices, setFlippedIndices] = useState<number[]>([]);
  
  const [playerScore, setPlayerScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [currentTurn, setCurrentTurn] = useState<TurnTracker>('player');
  const [memory, setMemory] = useState<MemoryItem[]>([]);
  const isProcessingRef = useRef(false);

  // Use refs to always have access to the latest state in async callbacks
  const cardsRef = useRef(cards);
  cardsRef.current = cards;
  const flippedRef = useRef(flippedIndices);
  flippedRef.current = flippedIndices;
  const statusRef = useRef(status);
  statusRef.current = status;

  const initGame = useCallback((diff: Difficulty) => {
    setDifficulty(diff);
    setStatus('playing');
    setPlayerScore(0);
    setAiScore(0);
    setCurrentTurn('player');
    setMemory([]);
    setFlippedIndices([]);
    isProcessingRef.current = false;
    
    // Select subset of fruits for the difficulty
    const selectedFruits = [...FRUITS].slice(0, diff.pairs);
    const deck = [...selectedFruits, ...selectedFruits];
    
    // Fisher-Yates shuffle
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    
    setCards(deck.map((fruit, idx) => ({
      id: idx,
      fruit,
      isFlipped: false,
      isMatched: false,
    })));
  }, []);

  // Check Win Condition based on pairs matched
  useEffect(() => {
    if (status === 'playing' && cards.length > 0) {
      if (cards.every(c => c.isMatched)) {
        if (playerScore > aiScore) setStatus('win');
        else if (aiScore > playerScore) setStatus('lose');
        else setStatus('tie');
      }
    }
  }, [cards, status, playerScore, aiScore]);

  // Core flip-and-match logic used by both player and AI
  const flipCard = useCallback((index: number, isAiAction: boolean) => {
    const currentCards = cardsRef.current;
    const currentFlipped = flippedRef.current;

    if (currentCards[index]?.isFlipped || currentCards[index]?.isMatched) return;
    if (currentFlipped.length >= 2) return;

    // Record in memory
    setMemory(prev => {
      const exists = prev.find(m => m.index === index);
      if (exists) return prev;
      return [...prev, { index, fruit: currentCards[index].fruit }];
    });

    // Flip the card
    setCards(prev => {
      const newCards = [...prev];
      newCards[index] = { ...newCards[index], isFlipped: true };
      return newCards;
    });

    const newFlipped = [...currentFlipped, index];
    setFlippedIndices(newFlipped);

    // Matching logic
    if (newFlipped.length === 2) {
      const [firstIdx, secondIdx] = newFlipped;
      const isMatch = currentCards[firstIdx].fruit === currentCards[secondIdx].fruit;

      if (isMatch) {
        // Match found!
        setTimeout(() => {
          setCards(prev => {
            const newCards = [...prev];
            newCards[firstIdx] = { ...newCards[firstIdx], isMatched: true };
            newCards[secondIdx] = { ...newCards[secondIdx], isMatched: true };
            return newCards;
          });
          
          if (isAiAction) setAiScore(s => s + 100);
          else setPlayerScore(s => s + 100);
          
          setFlippedIndices([]);
          // The current player keeps their turn on a match
          // For AI, we set isProcessingRef to false so it can try again
          if (isAiAction) {
            isProcessingRef.current = false;
          }
        }, 800);
      } else {
        // No match — flip cards back and switch turns
        setTimeout(() => {
          setCards(prev => {
            const newCards = [...prev];
            newCards[firstIdx] = { ...newCards[firstIdx], isFlipped: false };
            newCards[secondIdx] = { ...newCards[secondIdx], isFlipped: false };
            return newCards;
          });
          setFlippedIndices([]);
          setCurrentTurn(prev => prev === 'player' ? 'ai' : 'player');
          isProcessingRef.current = false;
        }, 1200);
      }
    }
  }, []);

  // Handle AI turn
  useEffect(() => {
    if (currentTurn !== 'ai' || status !== 'playing') return;
    if (isProcessingRef.current) return;

    const runAiTurn = async () => {
      isProcessingRef.current = true;

      const currentCards = cardsRef.current;
      const unmatchedIndices = currentCards
        .map((c, i) => (!c.isMatched ? i : -1))
        .filter(i => i !== -1);
      
      if (unmatchedIndices.length < 2) return;

      // Add delay so it feels natural
      await new Promise(r => setTimeout(r, 1500));

      // Safety check: game might have ended during delay
      if (statusRef.current !== 'playing') return;

      let choices: number[];

      try {
        const payload = {
          difficulty: difficulty.id,
          boardState: {
            totalCards: currentCards.length,
            memory: memory,
            matchedCards: currentCards
              .map((c, i) => (c.isMatched ? i : -1))
              .filter(i => i !== -1),
          },
        };

        const res = await fetch('/api/ai-turn', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        const data = await res.json();
        choices = data.choices;

        // Re-read unmatched indices from latest state
        const latestCards = cardsRef.current;
        const latestUnmatched = latestCards
          .map((c, i) => (!c.isMatched ? i : -1))
          .filter(i => i !== -1);

        // Validate AI response
        if (
          !Array.isArray(choices) ||
          choices.length !== 2 ||
          choices[0] === choices[1] ||
          !latestUnmatched.includes(choices[0]) ||
          !latestUnmatched.includes(choices[1])
        ) {
          console.warn('AI returned invalid choices, falling back to random.');
          choices = pickRandomPair(latestUnmatched);
        }
      } catch (err) {
        console.error('Failed to call AI API, using random fallback:', err);
        const latestCards = cardsRef.current;
        const latestUnmatched = latestCards
          .map((c, i) => (!c.isMatched ? i : -1))
          .filter(i => i !== -1);
        choices = pickRandomPair(latestUnmatched);
      }

      // Flip first card
      flipCard(choices[0], true);
      // Delay between flips
      await new Promise(r => setTimeout(r, 800));
      // Flip second card
      flipCard(choices[1], true);
    };

    runAiTurn();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTurn, status]);

  // Utility: pick two random unmatched indices
  function pickRandomPair(unmatchedIndices: number[]): number[] {
    const shuffled = [...unmatchedIndices].sort(() => Math.random() - 0.5);
    return [shuffled[0], shuffled[1]];
  }

  const handleCardClick = (index: number) => {
    if (status !== 'playing') return;
    if (currentTurn === 'ai') return; // Prevent human clicks during AI turn
    if (isProcessingRef.current) return;
    flipCard(index, false);
  };

  const getGridClass = () => {
    if (difficulty.id === 'easy') return 'grid-easy';
    if (difficulty.id === 'medium') return 'grid-medium';
    if (difficulty.id === 'hard') return 'grid-hard';
    return '';
  };

  return (
    <div className="app-container">
      {status !== 'menu' && (
        <header className="glass-panel" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', textAlign: 'center' }}>
          <div className="score-display">
             <span className="stat-label">You</span>
             <span className="stat-value">{playerScore}</span>
             {currentTurn === 'player' && <div style={{width: 8, height: 8, background: 'var(--color-success)', borderRadius: '50%', marginTop: 4}}/>}
          </div>
          <div className="level-indicator" style={{ alignSelf: 'center' }}>
            Level: {difficulty.name}
            <div style={{fontSize: '0.9rem', color: 'var(--color-text-main)', marginTop: 4}}>{currentTurn === 'player' ? "Your Turn" : "AI Thinking..."}</div>
          </div>
          <div className="score-display">
            <span className="stat-label">AI</span>
            <span className="stat-value">{aiScore}</span>
            {currentTurn === 'ai' && <div style={{width: 8, height: 8, background: '#ff4757', borderRadius: '50%', marginTop: 4}}/>}
          </div>
        </header>
      )}

      <main>
        {status !== 'menu' && (
          <div className={`card-grid ${getGridClass()}`}>
            {cards.map((card, idx) => (
              <div
                key={card.id}
                className={`fruit-card ${(card.isFlipped || card.isMatched) ? 'flipped' : ''} ${card.isMatched ? 'matched' : ''}`}
                onClick={() => handleCardClick(idx)}
              >
                <div className="card-face card-back"></div>
                <div className="card-face card-front">{card.fruit}</div>
              </div>
            ))}
          </div>
        )}
      </main>

      {(status === 'menu' || status === 'win' || status === 'lose' || status === 'tie') && (
        <div className="menu-overlay">
          <div className="menu-content glass-panel">
            {status === 'menu' && (
              <>
                <h1 className="menu-title text-gradient">Fruit Match Mania</h1>
                {Object.values(DIFFICULTIES).map((diff) => (
                  <button key={diff.id} className="btn" onClick={() => initGame(diff)}>
                    Play {diff.name}
                  </button>
                ))}
              </>
            )}

            {status === 'win' && (
              <>
                <h1 className="menu-title text-gradient" style={{ color: 'var(--color-success)' }}>You Won!</h1>
                <h2 style={{ fontSize: '1.5rem', marginBottom: '1rem' }}>You: {playerScore} | AI: {aiScore}</h2>
                <div style={{ display: 'flex', gap: '1rem' }}>
                  <button className="btn btn-primary" onClick={() => initGame(difficulty)}>Play Again</button>
                  <button className="btn" onClick={() => setStatus('menu')}>Menu</button>
                </div>
              </>
            )}

            {status === 'lose' && (
              <>
                <h1 className="menu-title" style={{ color: '#ff4757', WebkitTextFillColor: '#ff4757' }}>AI Wins!</h1>
                <h2 style={{ fontSize: '1.5rem', marginBottom: '1rem' }}>You: {playerScore} | AI: {aiScore}</h2>
                <div style={{ display: 'flex', gap: '1rem' }}>
                  <button className="btn btn-primary" onClick={() => initGame(difficulty)}>Try Again</button>
                  <button className="btn" onClick={() => setStatus('menu')}>Menu</button>
                </div>
              </>
            )}

            {status === 'tie' && (
              <>
                <h1 className="menu-title text-gradient" style={{ color: '#ffa502' }}>It's a Tie!</h1>
                <h2 style={{ fontSize: '1.5rem', marginBottom: '1rem' }}>Both scored: {playerScore}</h2>
                <div style={{ display: 'flex', gap: '1rem' }}>
                  <button className="btn btn-primary" onClick={() => initGame(difficulty)}>Rematch</button>
                  <button className="btn" onClick={() => setStatus('menu')}>Menu</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
