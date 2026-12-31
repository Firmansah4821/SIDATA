import { Loader2 } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useAppIdentity } from '@/hooks/useAppIdentity';
import AuthPage from '@/pages/Auth';
import UserDashboard from '@/pages/UserDashboard';
import AdminDashboard from '@/pages/AdminDashboard';

export default function Index() {
  const auth = useAuth();
  const { ready: identityReady } = useAppIdentity();

  if (auth.loading || !identityReady) {
    return (
      <div className="h-[100dvh] w-full flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground font-medium">Memuat...</p>
        </div>
      </div>
    );
  }

  if (!auth.user) {
    return (
      <AuthPage
        onSignIn={auth.signIn}
        onQuickOperatorSignIn={auth.signInQuickOperator}
      />
    );
  }

  if (auth.isAdmin) {
    return <AdminDashboard auth={auth} />;
  }

  return <UserDashboard auth={auth} />;
}
