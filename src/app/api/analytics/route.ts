import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export async function GET() {
  try {
    // 1. Fetch all leads summary
    const { data: leads, error: leadsErr } = await supabase
      .from('site_leads')
      .select('id, status, captured_by_name, claimed_by_name, created_at, project_name, contact_phone');

    if (leadsErr) {
      console.error('Analytics fetch leads error:', leadsErr);
      return NextResponse.json({
        success: true,
        analytics: {
          totalLeads: 0,
          wonCount: 0,
          conversionRate: '0',
          statusCounts: {
            UNCLAIMED: 0,
            CLAIMED: 0,
            CONTACTED: 0,
            INTERESTED: 0,
            QUOTE_SENT: 0,
            WON: 0,
            LOST: 0,
            INVALID: 0,
          },
          agentStats: [],
          callerStats: [],
          pendingFollowUps: 0,
          overdueFollowUps: 0,
          recentActivities: [],
        },
      });
    }

    const allLeads = leads || [];
    const statusCounts: Record<string, number> = {
      UNCLAIMED: 0,
      CLAIMED: 0,
      CONTACTED: 0,
      INTERESTED: 0,
      QUOTE_SENT: 0,
      WON: 0,
      LOST: 0,
      INVALID: 0,
    };

    const agentMap: Record<string, { name: string; id: string; leads_captured: number; last_submission_at: string }> = {};
    const callerMap: Record<string, { name: string; id: string; leads_claimed: number; deals_won: number; total_calls_made: number }> = {};

    let totalLeads = allLeads.length;

    for (const lead of allLeads) {
      const st = lead.status || 'UNCLAIMED';
      if (statusCounts[st] !== undefined) {
        statusCounts[st]++;
      } else {
        statusCounts[st] = 1;
      }

      // Agent aggregation
      const agent = (lead.captured_by_name || 'Staff').trim();
      if (!agentMap[agent]) {
        agentMap[agent] = {
          name: agent,
          id: agent,
          leads_captured: 0,
          last_submission_at: lead.created_at,
        };
      }
      agentMap[agent].leads_captured++;
      if (new Date(lead.created_at) > new Date(agentMap[agent].last_submission_at)) {
        agentMap[agent].last_submission_at = lead.created_at;
      }

      // Caller aggregation
      if (lead.claimed_by_name) {
        const caller = lead.claimed_by_name.trim();
        if (!callerMap[caller]) {
          callerMap[caller] = {
            name: caller,
            id: caller,
            leads_claimed: 0,
            deals_won: 0,
            total_calls_made: 0,
          };
        }
        callerMap[caller].leads_claimed++;
        if (lead.status === 'WON') {
          callerMap[caller].deals_won++;
        }
      }
    }

    const wonCount = statusCounts['WON'] || 0;
    const conversionRate = totalLeads > 0 ? ((wonCount / totalLeads) * 100).toFixed(1) : '0';

    const agentStats = Object.values(agentMap).sort((a, b) => b.leads_captured - a.leads_captured);
    const callerStats = Object.values(callerMap).sort((a, b) => b.deals_won - a.deals_won);

    // 2. Follow-ups
    const nowIso = new Date().toISOString();
    const { data: followUps } = await supabase
      .from('site_follow_ups')
      .select('id, status, scheduled_at')
      .eq('status', 'PENDING');

    const pendingList = followUps || [];
    const pendingFollowUps = pendingList.length;
    const overdueFollowUps = pendingList.filter((f) => f.scheduled_at && f.scheduled_at < nowIso).length;

    // 3. Recent activities
    const { data: recentActivities } = await supabase
      .from('site_activities')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(20);

    return NextResponse.json({
      success: true,
      analytics: {
        totalLeads,
        wonCount,
        conversionRate,
        statusCounts,
        agentStats,
        callerStats,
        pendingFollowUps,
        overdueFollowUps,
        recentActivities: recentActivities || [],
      },
    });
  } catch (error) {
    console.error('Analytics error:', error);
    return NextResponse.json({ success: false, error: 'Failed to load analytics' }, { status: 500 });
  }
}
