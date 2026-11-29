import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { randomUUID } from 'node:crypto';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const status = searchParams.get('status');
    const claimedById = searchParams.get('claimed_by_id');
    const claimedByName = searchParams.get('claimed_by_name');
    const capturedById = searchParams.get('captured_by_id');
    const capturedByName = searchParams.get('captured_by_name');
    const search = searchParams.get('search')?.trim();

    let query = supabase.from('site_leads').select('*').order('created_at', { ascending: false });

    if (status) {
      query = query.eq('status', status);
    }
    if (claimedById) {
      query = query.eq('claimed_by_id', claimedById);
    }
    if (claimedByName) {
      query = query.eq('claimed_by_name', claimedByName);
    }
    if (capturedById) {
      query = query.eq('captured_by_id', capturedById);
    }
    if (capturedByName) {
      query = query.eq('captured_by_name', capturedByName);
    }
    if (search) {
      query = query.or(
        `project_name.ilike.%${search}%,contact_name.ilike.%${search}%,contact_phone.ilike.%${search}%,site_address.ilike.%${search}%`
      );
    }

    const { data: leads, error } = await query;

    if (error) {
      console.error('Supabase fetch leads error:', error);
      // Graceful fallback if schema is still being migrated
      return NextResponse.json({ success: true, leads: [] });
    }

    return NextResponse.json({ success: true, leads: leads || [] });
  } catch (error) {
    if ((error as any)?.digest) throw error;
    console.error('Fetch leads error:', error);
    return NextResponse.json({ success: false, error: 'Failed to fetch leads' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      project_name,
      contact_name,
      contact_phone,
      contact_role = 'CONTRACTOR',
      site_address,
      latitude,
      longitude,
      maps_url,
      construction_stage = 'FOUNDATION',
      material_requirements,
      estimated_budget,
      notes,
      photo_url,
      captured_by_id,
      staff_name,
      captured_by_name,
      // Vardhman Site Visit Slip Fields
      ihb_name,
      ihb_phone,
      contractor_name,
      contractor_phone,
      engineer_name,
      engineer_phone,
      site_area,
      cement_brand,
      cement_rate,
      tmt_brand,
      cover_block_sizes,
    } = body;

    const resolvedStaffName = staff_name?.trim() || captured_by_name?.trim() || 'Staff';
    const resolvedAgentId = captured_by_id || 'user_agent_1';

    // Resolve primary contact name and phone from IHB / Contractor / Direct fields
    const resolvedContactName =
      contact_name?.trim() ||
      ihb_name?.trim() ||
      contractor_name?.trim() ||
      engineer_name?.trim() ||
      'Site Contact';

    const rawPhone =
      contact_phone ||
      ihb_phone ||
      contractor_phone ||
      engineer_phone ||
      '';

    const cleanPhone = rawPhone.replace(/\D/g, '').slice(-10);

    const resolvedProjectName =
      project_name?.trim() ||
      (ihb_name?.trim() ? `${ihb_name.trim()} Site` : null) ||
      (contractor_name?.trim() ? `${contractor_name.trim()} Site` : null) ||
      (site_address?.trim() ? `${site_address.trim().split(',')[0]} Site` : 'Site Visit');

    if (!site_address?.trim()) {
      return NextResponse.json(
        { success: false, error: 'Site address/location is required.' },
        { status: 400 }
      );
    }

    if (!cleanPhone || cleanPhone.length !== 10) {
      return NextResponse.json(
        { success: false, error: 'Please enter at least one valid 10-digit mobile number (IHB, Contractor, or Engineer).' },
        { status: 400 }
      );
    }

    // Check duplicate in Supabase
    const { data: existingList } = await supabase
      .from('site_leads')
      .select('id, project_name, contact_name, status')
      .eq('contact_phone', cleanPhone)
      .limit(1);

    if (existingList && existingList.length > 0) {
      const existing = existingList[0];
      return NextResponse.json(
        {
          success: false,
          error: `Duplicate: Lead with phone ${cleanPhone} already exists as "${existing.project_name}" (Status: ${existing.status}).`,
          existingLead: existing,
        },
        { status: 409 }
      );
    }

    const leadId = 'lead_' + randomUUID().substring(0, 8);
    const calculatedMapsUrl =
      maps_url || (latitude && longitude ? `https://maps.google.com/?q=${latitude},${longitude}` : null);

    const leadPayload = {
      id: leadId,
      project_name: resolvedProjectName,
      contact_name: resolvedContactName,
      contact_phone: cleanPhone,
      contact_role,
      site_address: site_address.trim(),
      latitude: latitude ? Number(latitude) : null,
      longitude: longitude ? Number(longitude) : null,
      maps_url: calculatedMapsUrl,
      construction_stage,
      material_requirements: material_requirements ? material_requirements.trim() : null,
      estimated_budget: estimated_budget ? estimated_budget.trim() : null,
      notes: notes ? notes.trim() : null,
      photo_url: photo_url || null,
      ihb_name: ihb_name ? ihb_name.trim() : null,
      ihb_phone: ihb_phone ? ihb_phone.replace(/\D/g, '').slice(-10) : null,
      contractor_name: contractor_name ? contractor_name.trim() : null,
      contractor_phone: contractor_phone ? contractor_phone.replace(/\D/g, '').slice(-10) : null,
      engineer_name: engineer_name ? engineer_name.trim() : null,
      engineer_phone: engineer_phone ? engineer_phone.replace(/\D/g, '').slice(-10) : null,
      site_area: site_area ? site_area.trim() : null,
      cement_brand: cement_brand ? cement_brand.trim() : null,
      cement_rate: cement_rate ? cement_rate.trim() : null,
      tmt_brand: tmt_brand ? tmt_brand.trim() : null,
      cover_block_sizes: cover_block_sizes ? cover_block_sizes.trim() : null,
      status: 'UNCLAIMED',
      captured_by_id: resolvedAgentId,
      captured_by_name: resolvedStaffName,
    };

    const { error: insertError } = await supabase.from('site_leads').insert([leadPayload]);

    if (insertError) {
      console.error('Supabase insert lead error:', insertError);
      return NextResponse.json(
        { success: false, error: insertError.message || 'Failed to save lead in cloud database' },
        { status: 500 }
      );
    }

    // Record activity in Supabase
    const actId = 'act_' + randomUUID().substring(0, 8);
    await supabase.from('site_activities').insert([
      {
        id: actId,
        lead_id: leadId,
        user_id: resolvedAgentId,
        user_name: resolvedStaffName,
        action: 'LEAD_CREATED',
        description: `${resolvedStaffName} logged new site lead: ${resolvedProjectName}`,
      },
    ]);

    return NextResponse.json({ success: true, leadId });
  } catch (error: any) {
    console.error('Create lead error:', error);
    return NextResponse.json({ success: false, error: error.message || 'Failed to create lead' }, { status: 500 });
  }
}
