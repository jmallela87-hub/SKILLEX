import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { signOut } from '@/services/auth';
import { useToast } from '@/components/ui/Toast';
import { toMessage } from '@/lib/errors';
import { LogOut } from 'lucide-react';

/** Confirmation-dialog-driven logout: Supabase sign-out, then redirect to the landing page. */
export function useLogout() {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = async () => {
    setLoading(true);
    try { await signOut(); setOpen(false); navigate('/', { replace: true }); }
    catch (e) { toast(toMessage(e), 'error'); }
    finally { setLoading(false); }
  };
  return {
    ask: () => setOpen(true),
    dialogProps: {
      open, loading, onClose: () => setOpen(false), onConfirm: confirm,
      title: 'Log out of SKILLEX?', text: 'Are you sure you want to sign out from your account?', confirmLabel: 'Log Out', icon: <LogOut className="h-10 w-10 text-red-600" strokeWidth={1.6} />,
    },
  };
}
