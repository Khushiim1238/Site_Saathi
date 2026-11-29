import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const phone = searchParams.get('phone')?.trim();

    if (!phone || phone.length < 5) {
      return NextResponse.json({ exists: false });
    }

    const cleanPhone = phone.replace(/\D/g, '').slice(-10);

    const { data: leads, error } = await supabase
      .from('site_leads')
      .select('id, project_name, contact_name, status, created_at, captured_by_name')
      .ilike('contact_phone', `%${cleanPhone}%`)
      .order('created_at', { ascending: false })
      .limit(1);

    if (error) {
      console.error('Check phone error:', error);
      return NextResponse.json({ exists: false });
    }

    if (leads && leads.length > 0) {
      return NextResponse.json({
        exists: true,
        lead: leads[0],
      });
    }

    return NextResponse.json({ exists: false });
  } catch (error) {
    if ((error as any)?.digest) throw error;
    console.error('Check phone error:', error);
    return NextResponse.json({ exists: false, error: 'Database check failed' }, { status: 500 });
  }
}
