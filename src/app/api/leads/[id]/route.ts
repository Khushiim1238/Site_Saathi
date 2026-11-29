import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { randomUUID } from 'node:crypto';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const { data: lead, error: leadErr } = await supabase
      .from('site_leads')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (leadErr || !lead) {
      return NextResponse.json({ success: false, error: 'Lead not found' }, { status: 404 });
    }

    const [callLogsRes, followUpsRes, activitiesRes] = await Promise.all([
      supabase.from('site_call_logs').select('*').eq('lead_id', id).order('created_at', { ascending: false }),
      supabase.from('site_follow_ups').select('*').eq('lead_id', id).order('scheduled_at', { ascending: true }),
      supabase.from('site_activities').select('*').eq('lead_id', id).order('created_at', { ascending: false }),
    ]);

    return NextResponse.json({
      success: true,
      lead,
      callLogs: callLogsRes.data || [],
      followUps: followUpsRes.data || [],
      activities: activitiesRes.data || [],
    });
  } catch (error) {
    console.error('Fetch lead details error:', error);
    return NextResponse.json({ success: false, error: 'Failed to fetch lead details' }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { status, lost_reason, user_id, user_name, notes } = body;

    const now = new Date().toISOString();
    const updates: Record<string, any> = { updated_at: now };

    if (status !== undefined) updates.status = status;
    if (lost_reason !== undefined) updates.lost_reason = lost_reason;
    if (notes !== undefined) updates.notes = notes;

    const { error: updateErr } = await supabase
      .from('site_leads')
      .update(updates)
      .eq('id', id);

    if (updateErr) {
      return NextResponse.json({ success: false, error: updateErr.message }, { status: 500 });
    }

    if (status) {
      const actId = 'act_' + randomUUID().substring(0, 8);
      const staff = user_name || 'Staff';
      await supabase.from('site_activities').insert([
        {
          id: actId,
          lead_id: id,
          user_id: user_id || null,
          user_name: staff,
          action: 'STATUS_CHANGED',
          description: `Status changed to ${status}${lost_reason ? ` (${lost_reason})` : ''}`,
        },
      ]);
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Update lead error:', error);
    return NextResponse.json({ success: false, error: error.message || 'Failed to update lead' }, { status: 500 });
  }
}
