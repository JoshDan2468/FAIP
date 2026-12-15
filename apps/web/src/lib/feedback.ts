import { toast } from "sonner";

// Callers supply a stable operation key; repeated feedback updates the same
// notification instead of stacking duplicates. Messages must be user-safe.
export const feedback = {
  success: (key: string, message: string) => toast.success(message, { id: key }),
  error: (key: string, message: string) => toast.error(message, { id: key, duration: 8000 }),
  warning: (key: string, message: string) => toast.warning(message, { id: key, duration: 8000 }),
  info: (key: string, message: string) => toast.info(message, { id: key }),
  loading: (key: string, message: string) => toast.loading(message, { id: key }),
  dismiss: (key: string) => toast.dismiss(key),
};
