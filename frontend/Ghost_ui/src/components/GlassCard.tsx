interface GlassCardProps {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
  hover?: boolean;
}

export default function GlassCard({ children, className = '', onClick, hover = false }: GlassCardProps) {
  return (
    <div
      onClick={onClick}
      className={`bg-white/5 backdrop-blur-lg border border-white/10 rounded-xl shadow-xl ${
        hover ? 'hover:bg-white/10 transition-all duration-300 cursor-pointer hover:shadow-2xl hover:border-cyan-500/30' : ''
      } ${className}`}
    >
      {children}
    </div>
  );
}
