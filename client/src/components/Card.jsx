export function Card({ children, className = '' }) {
  return (
    <div className={`card p-4 sm:p-6 ${className}`}>
      {children}
    </div>
  );
}

export function CardTitle({ children, className = '' }) {
  return (
    <h3 className={`font-display text-base sm:text-lg md:text-xl font-bold text-white ${className}`}>
      {children}
    </h3>
  );
}
