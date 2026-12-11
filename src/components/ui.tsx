import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  ChevronDown,
  LoaderCircle,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "../lib/utils";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "quiet";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: "sm" | "md" | "lg";
  icon?: LucideIcon;
  trailingIcon?: LucideIcon;
  loading?: boolean;
}

export function Button({
  variant = "secondary",
  size = "md",
  icon: Icon,
  trailingIcon: Trailing,
  loading,
  className,
  children,
  disabled,
  ...props
}: ButtonProps) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.985 }}
      transition={{ duration: 0.12 }}
      disabled={disabled || loading}
      className={cn("sp-button", `sp-button--${variant}`, `sp-button--${size}`, className)}
      {...(props as Record<string, unknown>)}
    >
      {loading ? (
        <LoaderCircle className="sp-spin" size={15} strokeWidth={1.8} />
      ) : Icon ? (
        <Icon size={15} strokeWidth={1.8} />
      ) : null}
      {children ? <span>{children}</span> : null}
      {Trailing ? <Trailing size={14} strokeWidth={1.8} /> : null}
    </motion.button>
  );
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: LucideIcon;
  label: string;
  size?: "sm" | "md";
  active?: boolean;
}

export function IconButton({
  icon: Icon,
  label,
  size = "md",
  active,
  className,
  ...props
}: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn("sp-icon-button", `sp-icon-button--${size}`, active && "is-active", className)}
      {...props}
    >
      <Icon size={size === "sm" ? 14 : 16} strokeWidth={1.8} />
    </button>
  );
}

interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: LucideIcon;
}

interface SegmentedProps<T extends string> {
  value: T;
  options: SegmentedOption<T>[];
  onChange: (value: T) => void;
  ariaLabel: string;
  fullWidth?: boolean;
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  fullWidth,
}: SegmentedProps<T>) {
  return (
    <div
      className={cn("sp-segmented", fullWidth && "is-full")}
      role="group"
      aria-label={ariaLabel}
    >
      {options.map((option) => {
        const Icon = option.icon;
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            className={cn("sp-segmented__item", active && "is-active")}
            onClick={() => onChange(option.value)}
            aria-pressed={active}
          >
            {active ? (
              <motion.span
                layoutId={`segment-${ariaLabel}`}
                className="sp-segmented__thumb"
                transition={{ type: "spring", stiffness: 520, damping: 38 }}
              />
            ) : null}
            <span className="sp-segmented__label">
              {Icon ? <Icon size={13} strokeWidth={1.8} /> : null}
              {option.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

interface FieldProps {
  label: string;
  hint?: string;
  children: ReactNode;
  htmlFor?: string;
  optional?: string;
}

export function Field({ label, hint, htmlFor, children, optional }: FieldProps) {
  return (
    <div className="sp-field">
      <label className="sp-field__label" htmlFor={htmlFor}>
        <span>{label}</span>
        {optional ? <em>{optional}</em> : null}
      </label>
      {children}
      {hint ? <p className="sp-field__hint">{hint}</p> : null}
    </div>
  );
}

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  children: ReactNode;
}

export function Select({ className, children, ...props }: SelectProps) {
  return (
    <span className={cn("sp-select", className)}>
      <select {...props}>{children}</select>
      <ChevronDown size={14} strokeWidth={1.8} aria-hidden />
    </span>
  );
}

interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
}

export function Toggle({ checked, onChange, label, description }: ToggleProps) {
  const id = useId();
  return (
    <label className="sp-toggle-row" htmlFor={id}>
      <span className="sp-toggle-row__copy">
        <span className="sp-toggle-row__label">{label}</span>
        {description ? <span className="sp-toggle-row__desc">{description}</span> : null}
      </span>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        className={cn("sp-toggle", checked && "is-on")}
        onClick={() => onChange(!checked)}
      >
        <motion.span
          layout
          transition={{ type: "spring", stiffness: 560, damping: 34 }}
          className="sp-toggle__thumb"
        />
      </button>
    </label>
  );
}

interface SliderProps {
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  label: string;
  display: string;
  disabled?: boolean;
}

export function Slider({
  value,
  min,
  max,
  step,
  onChange,
  label,
  display,
  disabled,
}: SliderProps) {
  const percent = ((value - min) / (max - min)) * 100;
  return (
    <div className={cn("sp-slider", disabled && "is-disabled")}>
      <div className="sp-slider__top">
        <span>{label}</span>
        <span className="sp-slider__value">{display}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
        style={{ "--range-progress": `${percent}%` } as CSSProperties}
        aria-label={label}
      />
    </div>
  );
}

interface DialogProps {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  labelledBy?: string;
}

export function Dialog({ open, onClose, children, className, labelledBy }: DialogProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          className="sp-dialog-layer"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          <button className="sp-dialog-scrim" onClick={onClose} aria-label="关闭弹窗" />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={labelledBy}
            className={cn("sp-dialog", className)}
            initial={{ opacity: 0, y: 18, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.99 }}
            transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
          >
            {children}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}

interface ToastData {
  id: number;
  message: string;
  tone?: "default" | "success" | "error";
}

interface ToastContextValue {
  showToast: (message: string, tone?: ToastData["tone"]) => void;
}

const ToastContext = createContext<ToastContextValue>({ showToast: () => undefined });

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastData | null>(null);
  const showToast = (message: string, tone: ToastData["tone"] = "default") => {
    setToast({ id: Date.now(), message, tone });
  };

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <AnimatePresence>
        {toast ? (
          <motion.div
            key={toast.id}
            className={cn("sp-toast", toast.tone && `is-${toast.tone}`)}
            initial={{ opacity: 0, y: 14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          >
            <span className="sp-toast__icon">
              {toast.tone === "error" ? (
                <X size={13} strokeWidth={2} />
              ) : (
                <Check size={13} strokeWidth={2.2} />
              )}
            </span>
            <span>{toast.message}</span>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="sp-empty">
      <span className="sp-empty__icon">
        <Icon size={22} strokeWidth={1.5} />
      </span>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}
