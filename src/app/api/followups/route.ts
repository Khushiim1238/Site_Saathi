import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const status = searchParams.get('status') || 'PENDING';

    let query = supabase.from('site_follow_ups').select(`
      *,
      site_leads (
        project_name,
        contact_name,
        contact_phone,
        site_address
      )
    `);

    if (status !== 'ALL') {
      query = query.eq('status', status);
    }

    query = query.order('scheduled_at', { ascending: true });

    const { data, error } = await query;

    if (error) {
      console.error('Fetch followups error:', error);
      return NextResponse.json({ success: true, followUps: [] });
    }

    // Flatten lead info for frontend compatibility
    const followUps = (data || []).map((fu: any) => ({
      ...fu,
      lead_project_name: fu.site_leads?.project_name,
      lead_contact_name: fu.site_leads?.contact_name,
      lead_contact_phone: fu.site_leads?.contact_phone,
      lead_site_address: fu.site_leads?.site_address,
    }));

    return NextResponse.json({ success: true, followUps });
  } catch (error) {
    if ((error as any)?.digest) throw error;
    console.error('Fetch followups error:', error);
    return NextResponse.json({ success: false, error: 'Failed to fetch followups' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, status = 'COMPLETED' } = body;

    if (!id) {
      return NextResponse.json({ success: false, error: 'Follow-up ID is required' }, { status: 400 });
    }

    const now = new Date().toISOString();

    const { error } = await supabase
      .from('site_follow_ups')
      .update({
        status,
        completed_at: status === 'COMPLETED' ? now : null,
      })
      .eq('id', id);

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Update followup error:', error);
    return NextResponse.json({ success: false, error: error.message || 'Failed to update followup' }, { status: 500 });
  }
}
