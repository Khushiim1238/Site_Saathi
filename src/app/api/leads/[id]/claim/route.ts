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
    const { caller_id = 'user_caller_1', caller_name } = body;

    const resolvedCallerName = caller_name?.trim() || 'Telecaller';

    // Check current lead state
    const { data: lead, error: fetchErr } = await supabase
      .from('site_leads')
      .select('id, status, claimed_by_name, claimed_by_id')
      .eq('id', id)
      .maybeSingle();

    if (fetchErr || !lead) {
      return NextResponse.json({ success: false, error: 'Lead not found' }, { status: 404 });
    }

    if (
      lead.status !== 'UNCLAIMED' &&
      lead.claimed_by_name &&
      lead.claimed_by_name !== resolvedCallerName
    ) {
      return NextResponse.json(
        { success: false, error: `This lead was already claimed by ${lead.claimed_by_name}.` },
        { status: 409 }
      );
    }

    const now = new Date().toISOString();

    const { error: updateErr } = await supabase
      .from('site_leads')
      .update({
        status: 'CLAIMED',
        claimed_by_id: caller_id,
        claimed_by_name: resolvedCallerName,
        claimed_at: now,
        updated_at: now,
      })
      .eq('id', id);

    if (updateErr) {
      return NextResponse.json({ success: false, error: updateErr.message }, { status: 500 });
    }

    // Insert activity log
    const actId = 'act_' + randomUUID().substring(0, 8);
    await supabase.from('site_activities').insert([
      {
        id: actId,
        lead_id: id,
        user_id: caller_id,
        user_name: resolvedCallerName,
        action: 'LEAD_CLAIMED',
        description: `${resolvedCallerName} claimed this lead from the calling pool.`,
      },
    ]);

    return NextResponse.json({ success: true, message: 'Lead claimed successfully' });
  } catch (error: any) {
    console.error('Claim lead error:', error);
    return NextResponse.json({ success: false, error: error.message || 'Failed to claim lead' }, { status: 500 });
  }
}
