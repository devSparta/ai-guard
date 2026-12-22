
import './App.css'

function App() {
  return (
    <main className="welcome">
      <div className="brand-icon" aria-hidden="true">
        <svg
          width="36"
          height="36"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      </div>

      <h1>AI Guard</h1>

      <p className="subtitle">
        Платформа защиты корпоративных AI-приложений
      </p>

      <section className="status-card" aria-label="Статус разработки">
        <div className="status-item">
          <span className="status-dot success" />
          Frontend инициализирован
        </div>

        <div className="status-item">
          <span className="status-dot success" />
          React + TypeScript + Vite
        </div>

        <div className="status-item">
          <span className="status-dot pending" />
          Backend ещё не подключён
        </div>
      </section>

      <footer className="welcome-footer">
        AI Guard · Development environment
      </footer>
    </main>
  )
}

export default App
