import { supabase } from '@/integrations/supabase/client';

export type AuditAction = 'create' | 'update' | 'delete' | 'login' | 'logout';
export type AuditTargetType = 'record' | 'user' | 'profile' | 'session';

export interface AuditActorSnapshot {
  userId: string;
  userName: string;
}

export async function logAudit(
  action: AuditAction,
  targetType: AuditTargetType,
  targetId?: string,
  details?: Record<string, unknown>,
  actor?: AuditActorSnapshot
) {
  try {
    let userId = actor?.userId;
    let userName = actor?.userName;

    if (!userId) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      userId = user.id;

      if (!userName) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('full_name')
          .eq('user_id', user.id)
          .maybeSingle();
        userName = profile?.full_name || user.email || 'Unknown';
      }
    }

    await supabase.from('audit_logs').insert({
      user_id: userId,
      user_name: userName || 'Unknown',
      action,
      target_type: targetType,
      target_id: targetId || null,
      details: details || {},
    });
  } catch (err) {
    console.error('Audit log error:', err);
  }
}
