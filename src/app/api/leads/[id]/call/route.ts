import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { randomUUID } from 'node:crypto';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const {
      caller_id = 'user_caller_1',
      caller_name,
      call_status,
      notes,
      duration_seconds = 0,
      follow_up_date,
      follow_up_reason,
      lost_reason,
    } = body;

    if (!call_status) {
      return NextResponse.json(
        { success: false, error: 'Call Status is required' },
        { status: 400 }
      );
    }

    const resolvedCallerName = caller_name?.trim() || 'Telecaller';
    const now = new Date().toISOString();

    // Map call_status to lead status
    let newLeadStatus = 'CONTACTED';
    if (call_status === 'INTERESTED') newLeadStatus = 'INTERESTED';
    else if (call_status === 'QUOTE_SENT') newLeadStatus = 'QUOTE_SENT';
    else if (call_status === 'WON') newLeadStatus = 'WON';
    else if (call_status === 'NOT_INTERESTED') newLeadStatus = 'LOST';
    else if (call_status === 'INVALID_NUMBER') newLeadStatus = 'INVALID';
    else if (call_status === 'CALLBACK_REQUESTED' || call_status === 'UNREACHABLE') newLeadStatus = 'CLAIMED';

    // 1. Insert into site_call_logs
    const callLogId = 'call_' + randomUUID().substring(0, 8);
    const { error: callErr } = await supabase.from('site_call_logs').insert([
      {
        id: callLogId,
        lead_id: id,
        caller_id,
        caller_name: resolvedCallerName,
        call_status,
        notes: notes || null,
        duration_seconds: Number(duration_seconds) || 0,
      },
    ]);

    if (callErr) {
      console.error('Supabase insert call log error:', callErr);
    }

    // 2. Update site_leads
    const { error: leadErr } = await supabase
      .from('site_leads')
      .update({
        status: newLeadStatus,
        last_contacted_at: now,
        lost_reason: lost_reason || (call_status === 'NOT_INTERESTED' ? notes : null),
        updated_at: now,
      })
      .eq('id', id);

    if (leadErr) {
      console.error('Supabase update lead error:', leadErr);
    }

    // 3. Record follow-up if requested
    let followUpId: string | null = null;
    if (follow_up_date) {
      followUpId = 'fu_' + randomUUID().substring(0, 8);
      await supabase.from('site_follow_ups').insert([
        {
          id: followUpId,
          lead_id: id,
          caller_id,
          caller_name: resolvedCallerName,
          scheduled_at: follow_up_date,
          reason: follow_up_reason || notes || 'Scheduled follow-up call',
          status: 'PENDING',
        },
      ]);
    }

    // 4. Record activity
    const actId = 'act_' + randomUUID().substring(0, 8);
    let desc = `${resolvedCallerName} logged call outcome: ${call_status}.`;
    if (notes) desc += ` Notes: "${notes}"`;
    if (follow_up_date) desc += ` Follow-up scheduled for ${new Date(follow_up_date).toLocaleString()}.`;

    await supabase.from('site_activities').insert([
      {
        id: actId,
        lead_id: id,
        user_id: caller_id,
        user_name: resolvedCallerName,
        action: 'CALL_LOGGED',
        description: desc,
      },
    ]);

    return NextResponse.json({
      success: true,
      callLogId,
      followUpId,
      newLeadStatus,
    });
  } catch (error: any) {
    console.error('Log call error:', error);
    return NextResponse.json({ success: false, error: error.message || 'Failed to log call' }, { status: 500 });
  }
}
