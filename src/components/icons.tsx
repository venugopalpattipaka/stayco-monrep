import {
  ArrowRight,
  Bath,
  Bed,
  Calendar,
  Check,
  ChevronDown as LucideChevronDown,
  ChevronLeft as LucideChevronLeft,
  ChevronRight as LucideChevronRight,
  ChevronUp as LucideChevronUp,
  Clock,
  Heart,
  Info,
  LayoutGrid,
  List,
  Mail,
  MapPin,
  Minus,
  Phone,
  Plus,
  Search,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  User,
  Users,
  X,
  type LucideProps,
} from "lucide-react";
import { cn } from "@/lib/utils";

type IconProps = LucideProps & {
  className?: string;
};

export function LogoMark() {
  return (
    <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--color-navy)] text-[var(--color-cream)] shadow-[0_12px_28px_rgba(27,46,75,0.18)]">
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
        <path
          d="M4 11.5L12 5L20 11.5V19H14.5V14H9.5V19H4V11.5Z"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

export function SearchIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return <Search className={cn("h-4 w-4", className)} aria-hidden="true" {...props} />;
}

export function BedIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return <Bed className={cn("h-4 w-4", className)} aria-hidden="true" {...props} />;
}

export function BathIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return <Bath className={cn("h-4 w-4", className)} aria-hidden="true" {...props} />;
}

export function GuestsIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return <Users className={cn("h-4 w-4", className)} aria-hidden="true" {...props} />;
}

export function CloseIcon({ className = "h-5 w-5", ...props }: IconProps) {
  return <X className={cn("h-5 w-5", className)} aria-hidden="true" {...props} />;
}

export function ChevronDown({ className = "h-4 w-4", ...props }: IconProps) {
  return <LucideChevronDown className={cn("h-4 w-4", className)} aria-hidden="true" {...props} />;
}

export function ChevronLeft({ className = "h-4 w-4", ...props }: IconProps) {
  return <LucideChevronLeft className={cn("h-4 w-4", className)} aria-hidden="true" {...props} />;
}

export function ChevronRight({ className = "h-4 w-4", ...props }: IconProps) {
  return <LucideChevronRight className={cn("h-4 w-4", className)} aria-hidden="true" {...props} />;
}

export function ChevronUp({ className = "h-4 w-4", ...props }: IconProps) {
  return <LucideChevronUp className={cn("h-4 w-4", className)} aria-hidden="true" {...props} />;
}

export function HeartIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return <Heart className={cn("h-4 w-4", className)} aria-hidden="true" {...props} />;
}

export function StarIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return <Star className={cn("h-4 w-4", className)} aria-hidden="true" {...props} />;
}

export function CalendarIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return <Calendar className={cn("h-4 w-4", className)} aria-hidden="true" {...props} />;
}

export function MapPinIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return <MapPin className={cn("h-4 w-4", className)} aria-hidden="true" {...props} />;
}

export function ShareIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return <Share2 className={cn("h-4 w-4", className)} aria-hidden="true" {...props} />;
}

export function CheckIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return <Check className={cn("h-4 w-4", className)} aria-hidden="true" {...props} />;
}

export function FilterIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return <SlidersHorizontal className={cn("h-4 w-4", className)} aria-hidden="true" {...props} />;
}

export function SparklesIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return <Sparkles className={cn("h-4 w-4", className)} aria-hidden="true" {...props} />;
}

export function ShieldCheckIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return <ShieldCheck className={cn("h-4 w-4", className)} aria-hidden="true" {...props} />;
}

export function ClockIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return <Clock className={cn("h-4 w-4", className)} aria-hidden="true" {...props} />;
}

export function ArrowRightIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return <ArrowRight className={cn("h-4 w-4", className)} aria-hidden="true" {...props} />;
}

export function PlusIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return <Plus className={cn("h-4 w-4", className)} aria-hidden="true" {...props} />;
}

export function MinusIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return <Minus className={cn("h-4 w-4", className)} aria-hidden="true" {...props} />;
}

export function PhoneIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return <Phone className={cn("h-4 w-4", className)} aria-hidden="true" {...props} />;
}

export function MailIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return <Mail className={cn("h-4 w-4", className)} aria-hidden="true" {...props} />;
}

export function UserIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return <User className={cn("h-4 w-4", className)} aria-hidden="true" {...props} />;
}

export function GridIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return <LayoutGrid className={cn("h-4 w-4", className)} aria-hidden="true" {...props} />;
}

export function ListIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return <List className={cn("h-4 w-4", className)} aria-hidden="true" {...props} />;
}

export function InfoIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return <Info className={cn("h-4 w-4", className)} aria-hidden="true" {...props} />;
}
