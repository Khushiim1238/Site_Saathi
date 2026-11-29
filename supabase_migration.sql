-- ========================================================
-- Site Saathi / Vardhman Site CRM Supabase Schema Migration
-- Run this script in your Supabase SQL Editor:
-- https://supabase.com/dashboard/project/tupbhcjhswcvyxgymkth/sql
-- ========================================================

-- 1. Create site_leads table
CREATE TABLE IF NOT EXISTS public.site_leads (
    id TEXT PRIMARY KEY DEFAULT ('lead_' || substr(md5(random()::text), 1, 8)),
    project_name TEXT,
    contact_name TEXT NOT NULL DEFAULT 'Site Contact',
    contact_phone TEXT NOT NULL,
    contact_role TEXT DEFAULT 'CONTRACTOR',
    site_address TEXT NOT NULL,
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    maps_url TEXT,
    construction_stage TEXT DEFAULT 'FOUNDATION',
    material_requirements TEXT,
    estimated_budget TEXT,
    notes TEXT,
    photo_url TEXT,
    status TEXT NOT NULL DEFAULT 'UNCLAIMED',
    lost_reason TEXT,
    captured_by_id TEXT DEFAULT 'user_agent_1',
    captured_by_name TEXT NOT NULL DEFAULT 'Staff',
    claimed_by_id TEXT,
    claimed_by_name TEXT,
    claimed_at TIMESTAMPTZ,
    last_contacted_at TIMESTAMPTZ,
    ihb_name TEXT,
    ihb_phone TEXT,
    contractor_name TEXT,
    contractor_phone TEXT,
    engineer_name TEXT,
    engineer_phone TEXT,
    site_area TEXT,
    cement_brand TEXT,
    cement_rate TEXT,
    tmt_brand TEXT,
    cover_block_sizes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for lightning-fast queries
CREATE INDEX IF NOT EXISTS idx_site_leads_status ON public.site_leads(status);
CREATE INDEX IF NOT EXISTS idx_site_leads_contact_phone ON public.site_leads(contact_phone);
CREATE INDEX IF NOT EXISTS idx_site_leads_created_at ON public.site_leads(created_at DESC);

-- Enable RLS and public policy
ALTER TABLE public.site_leads ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public access site_leads" ON public.site_leads;
CREATE POLICY "Public access site_leads" ON public.site_leads FOR ALL USING (true) WITH CHECK (true);

-- 2. Create site_call_logs table
CREATE TABLE IF NOT EXISTS public.site_call_logs (
    id TEXT PRIMARY KEY DEFAULT ('call_' || substr(md5(random()::text), 1, 8)),
    lead_id TEXT NOT NULL REFERENCES public.site_leads(id) ON DELETE CASCADE,
    caller_id TEXT,
    caller_name TEXT NOT NULL DEFAULT 'Caller',
    call_status TEXT NOT NULL,
    notes TEXT,
    duration_seconds INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.site_call_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public access site_call_logs" ON public.site_call_logs;
CREATE POLICY "Public access site_call_logs" ON public.site_call_logs FOR ALL USING (true) WITH CHECK (true);

-- 3. Create site_follow_ups table
CREATE TABLE IF NOT EXISTS public.site_follow_ups (
    id TEXT PRIMARY KEY DEFAULT ('fu_' || substr(md5(random()::text), 1, 8)),
    lead_id TEXT NOT NULL REFERENCES public.site_leads(id) ON DELETE CASCADE,
    caller_id TEXT,
    caller_name TEXT,
    scheduled_at TIMESTAMPTZ,
    reason TEXT,
    status TEXT NOT NULL DEFAULT 'PENDING',
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.site_follow_ups ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public access site_follow_ups" ON public.site_follow_ups;
CREATE POLICY "Public access site_follow_ups" ON public.site_follow_ups FOR ALL USING (true) WITH CHECK (true);

-- 4. Create site_activities table
CREATE TABLE IF NOT EXISTS public.site_activities (
    id TEXT PRIMARY KEY DEFAULT ('act_' || substr(md5(random()::text), 1, 8)),
    lead_id TEXT REFERENCES public.site_leads(id) ON DELETE CASCADE,
    user_id TEXT,
    user_name TEXT,
    action TEXT NOT NULL,
    description TEXT NOT NULL,
    metadata TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.site_activities ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public access site_activities" ON public.site_activities;
CREATE POLICY "Public access site_activities" ON public.site_activities FOR ALL USING (true) WITH CHECK (true);
