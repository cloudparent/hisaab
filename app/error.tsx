'use client';
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="cover"><div className="cover-book">
      <h1>This page couldn’t load</h1>
      <p className="lead">The database may be waking up. Wait a few seconds, then try again.</p>
      <button className="button gold" onClick={reset}>Try again</button>
    </div></main>
  );
}
