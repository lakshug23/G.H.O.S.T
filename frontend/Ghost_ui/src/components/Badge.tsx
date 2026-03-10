interface BadgeProps {
  children: React.ReactNode;
  variant?: 'low' | 'medium' | 'high' | 'processed' | 'pending' | 'bronze' | 'silver' | 'gold' | 'platinum';
  className?: string;
}

export default function Badge({ children, variant = 'medium', className = '' }: BadgeProps) {
  const variants = {
    low: 'bg-green-500/20 text-green-400 border-green-500/30',
    medium: 'bg-orange-500/20 text-orange-400 border-orange-500/30',
    high: 'bg-red-500/20 text-red-400 border-red-500/30',
    processed: 'bg-cyan-500/20 text-cyan-400 border-cyan-500/30',
    pending: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
    bronze: 'bg-amber-700/20 text-amber-500 border-amber-700/30',
    silver: 'bg-gray-400/20 text-gray-300 border-gray-400/30',
    gold: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
    platinum: 'bg-cyan-400/20 text-cyan-300 border-cyan-400/30'
  };

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${variants[variant]} ${className}`}>
      {children}
    </span>
  );
}
