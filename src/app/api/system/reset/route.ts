import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action } = body;

    if (action === 'CLEAR_ALL_LEADS') {
      // Wipes all leads, calls, reminders, and activities from cloud database
      await Promise.all([
        supabase.from('site_activities').delete().neq('id', ''),
        supabase.from('site_follow_ups').delete().neq('id', ''),
        supabase.from('site_call_logs').delete().neq('id', ''),
        supabase.from('site_leads').delete().neq('id', ''),
      ]);

      return NextResponse.json({
        success: true,
        message: 'All leads and call records have been wiped clean from the database.',
      });
    }

    return NextResponse.json({ success: false, error: 'Invalid action' }, { status: 400 });
  } catch (error: any) {
    console.error('System reset error:', error);
    return NextResponse.json({ success: false, error: error.message || 'Operation failed' }, { status: 500 });
  }
}
