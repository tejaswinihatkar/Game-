import { useState, useEffect, useCallback } from 'react';
import './App.css';

type Difficulty = { id: string; name: string; rows: number; cols: number; time: number; pairs: number };

const DIFFICULTIES: Record<string, Difficulty> = {
  easy: { id: 'easy', name: 'Easy', rows: 3, cols: 4, time: 90, pairs: 6 },
  medium: { id: 'medium', name: 'Medium', rows: 4, cols: 4, time: 120, pairs: 8 },
  hard: { id: 'hard', name: 'Hard', rows: 4, cols: 5, time: 150, pairs: 10 },
};

const FRUITS = ['🍎', '🍌', '🍊', '🍇', '🍍', '🍉', '🍓', '🍒', '🥝', '🥥'];

type Card = { id: number; fruit: string; isFlipped: boolean; isMatched: boolean };
type GameStatus = 'menu' | 'playing' | 'win' | 'lose';

function App() {
  const [status, setStatus] = useState<GameStatus>('menu');
  const [difficulty, setDifficulty] = useState<Difficulty>(DIFFICULTIES.easy);
  const [cards, setCards] = useState<Card[]>([]);
  const [flippedIndices, setFlippedIndices] = useState<number[]>([]);
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(0);

  // Initialize Game
  const initGame = useCallback((diff: Difficulty) => {
    setDifficulty(diff);
    setStatus('playing');
    setScore(0);
    setTimeLeft(diff.time);
    setFlippedIndices([]);
    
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

  // Timer Effect
  useEffect(() => {
    if (status !== 'playing') return;
    const timer = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(timer);
          setStatus('lose');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [status]);

  // Win condition check
  useEffect(() => {
    if (status === 'playing' && cards.length > 0) {
      if (cards.every(c => c.isMatched)) {
        setStatus('win');
      }
    }
  }, [cards, status]);

  const handleCardClick = (index: number) => {
    // Ignore if not playing, or clicks are already processing, or card is already flipped/matched
    if (status !== 'playing') return;
    if (flippedIndices.length >= 2) return;
    if (cards[index].isFlipped || cards[index].isMatched) return;

    // Flip the card
    setCards(prev => {
      const newCards = [...prev];
      newCards[index].isFlipped = true;
      return newCards;
    });

    const newFlipped = [...flippedIndices, index];
    setFlippedIndices(newFlipped);

    // Matching logic
    if (newFlipped.length === 2) {
      const [firstIdx, secondIdx] = newFlipped;
      if (cards[firstIdx].fruit === cards[secondIdx].fruit) {
        // Match!
        setTimeout(() => {
          setCards(prev => {
            const newCards = [...prev];
            newCards[firstIdx].isMatched = true;
            newCards[secondIdx].isMatched = true;
            return newCards;
          });
          setScore(s => s + 100);
          setFlippedIndices([]);
        }, 600);
      } else {
        // No match
        setTimeout(() => {
          setCards(prev => {
            const newCards = [...prev];
            newCards[firstIdx].isFlipped = false;
            newCards[secondIdx].isFlipped = false;
            return newCards;
          });
          setFlippedIndices([]);
        }, 1000); // 1s delay before flipping back
      }
    }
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
        <header className="glass-panel">
          <div className="level-indicator">Level: {difficulty.name}</div>
          <div className="score-display">
            <span className="stat-label">Score</span>
            <span className="stat-value">{score}</span>
          </div>
          <div className={`timer-display ${timeLeft <= 10 ? 'low-time' : ''}`}>
            <span className="stat-label">Time</span>
            <span className="stat-value">{Math.floor(timeLeft / 60)}:{(timeLeft % 60).toString().padStart(2, '0')}</span>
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

      {(status === 'menu' || status === 'win' || status === 'lose') && (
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
                <h2 style={{ fontSize: '2rem', marginBottom: '1rem' }}>Final Score: {score + timeLeft * 10}</h2>
                <div style={{ display: 'flex', gap: '1rem' }}>
                  <button className="btn btn-primary" onClick={() => initGame(difficulty)}>Play Again</button>
                  <button className="btn" onClick={() => setStatus('menu')}>Menu</button>
                </div>
              </>
            )}

            {status === 'lose' && (
              <>
                <h1 className="menu-title" style={{ color: '#ff4757', WebkitTextFillColor: '#ff4757' }}>Time's Up!</h1>
                <h2 style={{ fontSize: '2rem', marginBottom: '1rem' }}>Score: {score}</h2>
                <div style={{ display: 'flex', gap: '1rem' }}>
                  <button className="btn btn-primary" onClick={() => initGame(difficulty)}>Try Again</button>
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
