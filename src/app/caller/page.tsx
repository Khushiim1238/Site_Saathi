'use client';

import React, { useState, useEffect } from 'react';
import { useUser } from '@/context/UserContext';
import { 
  PhoneCall, 
  Phone, 
  Check, 
  CheckCircle2,
  MapPin, 
  Loader2, 
  ChevronRight,
  Clock,
  ThumbsUp,
  CalendarClock,
  PhoneOff,
  XCircle,
  X,
  Sparkles,
  Building2,
  Tag
} from 'lucide-react';
import { Lead } from '@/lib/types';

export default function CallingDeskPage() {
  const { staffName, openStaffNamePrompt } = useUser();

  const [activeTab, setActiveTab] = useState<'POOL' | 'MY_CALLS' | 'REMINDERS'>('POOL');

  // Leads Data
  const [poolLeads, setPoolLeads] = useState<Lead[]>([]);
  const [myLeads, setMyLeads] = useState<Lead[]>([]);
  const [followUps, setFollowUps] = useState<any[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [mounted, setMounted] = useState(false);

  // Calling & Outcome Action Modal
  const [activeLead, setActiveLead] = useState<Lead | null>(null);
  const [callNotes, setCallNotes] = useState('');
  const [followUpTime, setFollowUpTime] = useState('Tomorrow 11 AM');
  const [submittingOutcome, setSubmittingOutcome] = useState(false);

  const LOCAL_SAVED_SITES_KEY = 'veer_local_logged_sites_v3';

  const getLocalSites = (): any[] => {
    try {
      const stored = localStorage.getItem(LOCAL_SAVED_SITES_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  };

  const updateLocalSite = (leadId: string, updates: Record<string, any>) => {
    try {
      const list = getLocalSites();
      const updated = list.map((item) => (item.id === leadId ? { ...item, ...updates } : item));
      localStorage.setItem(LOCAL_SAVED_SITES_KEY, JSON.stringify(updated));
    } catch {
      // silent
    }
  };

  useEffect(() => {
    setMounted(true);
  }, []);

  const fetchAllData = async (isBackground = false) => {
    if (!isBackground) setInitialLoading(true);

    const localList = getLocalSites();

    try {
      const callerId = 'user_caller_1';
      const poolPromise = fetch('/api/leads?status=UNCLAIMED').then((r) => r.json());
      const myLeadsPromise = fetch(`/api/leads?claimed_by_name=${encodeURIComponent(staffName || 'Staff')}`).then((r) => r.json());
      const fuPromise = fetch(`/api/followups?status=PENDING`).then((r) => r.json());

      const [poolData, myData, fuData] = await Promise.all([poolPromise, myLeadsPromise, fuPromise]);

      if (poolData.success) {
        const serverPool = Array.isArray(poolData.leads) ? poolData.leads : [];
        const mergedPool = [...serverPool];
        for (const loc of localList) {
          const isUnclaimed = !loc.status || loc.status === 'UNCLAIMED';
          if (isUnclaimed && !mergedPool.some((m) => m.id === loc.id || (m.contact_phone && m.contact_phone === loc.contact_phone))) {
            mergedPool.unshift(loc);
          }
        }
        setPoolLeads(mergedPool);
      } else if (localList.length > 0) {
        setPoolLeads(localList.filter((l) => !l.status || l.status === 'UNCLAIMED'));
      }

      if (myData.success) {
        const serverMy = Array.isArray(myData.leads) ? myData.leads : [];
        const mergedMy = [...serverMy];
        for (const loc of localList) {
          if (loc.claimed_by_name === (staffName || 'Staff') && !mergedMy.some((m) => m.id === loc.id)) {
            mergedMy.unshift(loc);
          }
        }
        setMyLeads(mergedMy);
      }

      if (fuData.success) setFollowUps(fuData.followUps);
    } catch (e) {
      console.error('Silent auto-sync error:', e);
      if (localList.length > 0) {
        setPoolLeads(localList.filter((l) => !l.status || l.status === 'UNCLAIMED'));
      }
    } finally {
      if (!isBackground) setInitialLoading(false);
    }
  };

  useEffect(() => {
    fetchAllData(false);
  }, [staffName]);

  // Real-time auto-refresh in background every 4s
  useEffect(() => {
    const timer = setInterval(() => {
      fetchAllData(true);
    }, 4000);
    return () => clearInterval(timer);
  }, [staffName]);

  // Claim Lead
  const handleClaim = async (leadId: string) => {
    const resolvedCaller = staffName || 'Staff';
    updateLocalSite(leadId, { status: 'CLAIMED', claimed_by_name: resolvedCaller });
    try {
      const res = await fetch(`/api/leads/${leadId}/claim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ caller_id: 'user_caller_1', caller_name: resolvedCaller }),
      });
      const data = await res.json();
      if (data.success) {
        fetchAllData(true);
        setActiveTab('MY_CALLS');
      } else {
        alert(data.error || 'Failed to claim');
      }
    } catch (e) {
      console.error(e);
      fetchAllData(true);
      setActiveTab('MY_CALLS');
    }
  };

  // Submit Outcome
  const submitOutcome = async (status: string, extraNote = '') => {
    if (!activeLead) return;
    setSubmittingOutcome(true);

    const resolvedCaller = staffName || 'Staff';
    updateLocalSite(activeLead.id, { status, last_outcome: status });

    let scheduledDate: string | null = null;
    if (status === 'CALLBACK_REQUESTED') {
      const d = new Date();
      d.setDate(d.getDate() + 1);
      d.setHours(11, 0, 0, 0);
      scheduledDate = d.toISOString();
    }

    try {
      const res = await fetch(`/api/leads/${activeLead.id}/call`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          caller_id: 'user_caller_1',
          caller_name: resolvedCaller,
          call_status: status,
          notes: callNotes ? `${callNotes}. ${extraNote}` : extraNote || 'Outcome updated',
          duration_seconds: 60,
          follow_up_date: scheduledDate,
          follow_up_reason: followUpTime,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setActiveLead(null);
        setCallNotes('');
        fetchAllData(true);
      } else {
        alert(data.error || 'Failed to record call');
      }
    } catch (e) {
      console.error(e);
      setActiveLead(null);
      fetchAllData(true);
    } finally {
      setSubmittingOutcome(false);
    }
  };

  return (
    <div className="w-full max-w-xl mx-auto px-4 py-6 pb-28 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Telecalling Desk</h1>
          <div className="flex items-center gap-1.5 mt-0.5 text-xs text-slate-500 font-medium">
            <span>Caller:</span>
            <button
              type="button"
              onClick={openStaffNamePrompt}
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg px-2.5 py-0.5 cursor-pointer"
            >
              <span>{staffName || 'Staff'}</span>
              <span className="text-slate-400 text-[10px]">✎</span>
            </button>
          </div>
        </div>
        <div className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-50 rounded-full text-slate-600 text-xs font-medium border border-slate-200">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
          <span>Live Sync</span>
        </div>
      </div>

      {/* Segmented Control */}
      <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-xl text-xs font-medium w-full">
        <button
          type="button"
          onClick={() => setActiveTab('POOL')}
          className={`py-2 px-1 rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            activeTab === 'POOL' ? 'bg-white text-slate-900 font-bold shadow-2xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <span>Available</span>
          {poolLeads.length > 0 && (
            <span className="min-w-4 h-4 px-1 rounded-full bg-slate-200 text-slate-800 text-[10px] font-mono font-bold flex items-center justify-center">
              {poolLeads.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('MY_CALLS')}
          className={`py-2 px-1 rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            activeTab === 'MY_CALLS' ? 'bg-white text-slate-900 font-bold shadow-2xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <span>My Leads</span>
          {myLeads.length > 0 && (
            <span className="min-w-4 h-4 px-1 rounded-full bg-slate-800 text-white text-[10px] font-mono font-bold flex items-center justify-center">
              {myLeads.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('REMINDERS')}
          className={`py-2 px-1 rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            activeTab === 'REMINDERS' ? 'bg-white text-slate-900 font-bold shadow-2xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <span>Callbacks</span>
          {followUps.length > 0 && (
            <span className="min-w-4 h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-mono font-bold flex items-center justify-center">
              {followUps.length}
            </span>
          )}
        </button>
      </div>

      {/* TAB 1: AVAILABLE POOL */}
      {activeTab === 'POOL' && (
        <div className="space-y-2.5">
          {initialLoading ? (
            <div className="p-12 text-center text-xs text-slate-400">
              <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-slate-400" />
              Loading pool leads...
            </div>
          ) : poolLeads.length === 0 ? (
            <div className="bg-white rounded-xl p-8 border border-slate-200/90 text-center shadow-2xs">
              <Check className="w-7 h-7 text-slate-300 mx-auto mb-2" />
              <h3 className="font-bold text-slate-900 text-sm">No Unclaimed Leads</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
                All leads have been claimed. As field agents add new sites, they appear here live.
              </p>
            </div>
          ) : (
            poolLeads.map((lead) => (
              <div
                key={lead.id}
                className="bg-white rounded-xl p-4 border border-slate-200/90 shadow-2xs space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <h3 className="font-bold text-slate-900 text-sm leading-snug truncate">
                      {lead.project_name}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1 font-medium">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{lead.site_address}</span>
                    </p>
                  </div>
                  <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 shrink-0">
                    {lead.construction_stage}
                  </span>
                </div>

                <div className="bg-slate-50/80 p-3 rounded-lg text-xs space-y-1 border border-slate-100">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 text-[11px]">Contact:</span>
                    <span className="font-semibold text-slate-800">{lead.contact_name} ({lead.contact_role})</span>
                  </div>
                  {lead.material_requirements && (
                    <div className="text-[11px] text-slate-600 pt-1 border-t border-slate-200/60">
                      <span className="text-slate-500">Needs:</span> {lead.material_requirements}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between pt-1 gap-2">
                  <span className="text-xs text-slate-500 font-medium truncate">
                    Logged by <strong className="text-slate-800">{lead.captured_by_name || 'Field Staff'}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleClaim(lead.id)}
                    className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-lg shadow-2xs flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                  >
                    <span>Claim Lead</span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 2: MY CLAIMED LEADS */}
      {activeTab === 'MY_CALLS' && (
        <div className="space-y-2.5">
          {initialLoading ? (
            <div className="p-12 text-center text-xs text-slate-400">
              <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-slate-400" />
              Loading your leads...
            </div>
          ) : myLeads.length === 0 ? (
            <div className="bg-white rounded-xl p-8 border border-slate-200/90 text-center shadow-2xs">
              <Phone className="w-7 h-7 text-slate-300 mx-auto mb-2" />
              <h3 className="font-bold text-slate-900 text-sm">No Active Leads</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
                Go to the Available tab to claim site leads and begin calling.
              </p>
            </div>
          ) : (
            myLeads.map((lead) => {
              const isWon = lead.status === 'WON';
              const isLost = lead.status === 'LOST';

              return (
                <div
                  key={lead.id}
                  className="bg-white rounded-xl p-4 border border-slate-200/90 shadow-2xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <h3 className="font-bold text-slate-900 text-sm leading-snug truncate">
                        {lead.project_name}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">{lead.site_address}</p>
                    </div>
                    <span
                      className={`text-xs font-semibold px-2 py-0.5 rounded-md shrink-0 ${
                        isWon
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : isLost
                          ? 'bg-slate-100 text-slate-600 border border-slate-200'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}
                    >
                      {lead.status}
                    </span>
                  </div>

                  <div className="text-xs bg-slate-50/80 p-2.5 rounded-lg flex items-center justify-between flex-wrap gap-1 border border-slate-100">
                    <span className="font-semibold text-slate-800">{lead.contact_name} ({lead.contact_role})</span>
                    <span className="font-mono font-bold text-slate-900">+91 {lead.contact_phone}</span>
                  </div>

                  {lead.material_requirements && (
                    <div className="text-[11px] text-slate-600 bg-slate-50 p-2 rounded-lg border border-slate-100">
                      <span className="text-slate-400">Needs:</span> {lead.material_requirements}
                    </div>
                  )}

                  {/* Actions */}
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <a
                      href={`tel:${lead.contact_phone}`}
                      onClick={() => setActiveLead(lead)}
                      className="py-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-lg shadow-2xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>Call Now</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => setActiveLead(lead)}
                      className="py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-xs rounded-lg border border-slate-200 transition-colors cursor-pointer"
                    >
                      <span>Record Outcome</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 3: REMINDERS */}
      {activeTab === 'REMINDERS' && (
        <div className="space-y-2.5">
          {followUps.length === 0 ? (
            <div className="bg-white rounded-xl p-8 border border-slate-200/90 text-center shadow-2xs">
              <Check className="w-7 h-7 text-slate-300 mx-auto mb-2" />
              <h3 className="font-bold text-slate-900 text-sm">No Pending Callbacks</h3>
              <p className="text-xs text-slate-500 mt-1">All scheduled follow-up calls are completed.</p>
            </div>
          ) : (
            followUps.map((fu) => (
              <div
                key={fu.id}
                className="bg-white rounded-xl p-4 border border-slate-200/90 shadow-2xs flex items-center justify-between gap-3"
              >
                <div className="flex-1 min-w-0">
                  <span className="text-[11px] font-semibold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                    Scheduled Callback
                  </span>
                  <h4 className="font-bold text-slate-900 text-sm mt-1 truncate">{fu.lead_project_name}</h4>
                  <p className="text-xs text-slate-500 mt-0.5 truncate">{fu.lead_contact_name} (+91 {fu.lead_contact_phone})</p>
                </div>

                <a
                  href={`tel:${fu.lead_contact_phone}`}
                  className="px-3.5 py-2 bg-slate-900 text-white font-semibold text-xs rounded-lg shadow-2xs flex items-center gap-1 shrink-0"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Call</span>
                </a>
              </div>
            ))
          )}
        </div>
      )}

      {/* Slide-Up / Centered Outcome Sheet */}
      {activeLead && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-2xl max-w-lg w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200/80 overflow-hidden">
            
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/50 flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-200/80 text-slate-700">
                    Call Result
                  </span>
                  {activeLead.construction_stage && (
                    <span className="text-[11px] font-medium text-slate-500">
                      {activeLead.construction_stage}
                    </span>
                  )}
                </div>
                <h3 className="font-bold text-slate-900 text-base mt-1 truncate">
                  {activeLead.project_name}
                </h3>
                <div className="flex items-center gap-3 mt-1 text-xs text-slate-600">
                  <span className="font-semibold text-slate-800">{activeLead.contact_name}</span>
                  <span>•</span>
                  <a
                    href={`tel:${activeLead.contact_phone}`}
                    className="font-mono font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1"
                  >
                    <Phone className="w-3 h-3" />
                    +91 {activeLead.contact_phone}
                  </a>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (!submittingOutcome) {
                    setActiveLead(null);
                    setCallNotes('');
                  }
                }}
                disabled={submittingOutcome}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="p-5 overflow-y-auto space-y-4">
              
              {/* Material requirement indicator if present */}
              {activeLead.material_requirements && (
                <div className="flex items-start gap-2 bg-slate-50 border border-slate-200/80 rounded-xl p-2.5 text-xs text-slate-700">
                  <Building2 className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold text-slate-900">Required: </span>
                    <span>{activeLead.material_requirements}</span>
                  </div>
                </div>
              )}

              {/* OUTCOME SELECTION */}
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2.5">
                  Select Call Outcome (परिणाम चुनें)
                </p>

                <div className="space-y-2.5">
                  
                  {/* 1. ORDER CONFIRMED / WON - BIG GREEN WITH TICK */}
                  <button
                    type="button"
                    onClick={() => submitOutcome('WON', 'Deal closed / Order booked!')}
                    disabled={submittingOutcome}
                    className="w-full text-left p-3.5 rounded-xl border-2 border-emerald-500 bg-emerald-50/90 hover:bg-emerald-100 transition-all shadow-xs flex items-center justify-between gap-3 group cursor-pointer focus:ring-2 focus:ring-emerald-500/20"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm group-hover:scale-105 transition-transform">
                        <CheckCircle2 className="w-6 h-6 stroke-[2.5]" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-emerald-950">
                            Order Confirmed
                          </span>
                          <span className="text-[10px] font-bold px-1.5 py-0.2 bg-emerald-600 text-white rounded">
                            DEAL WON
                          </span>
                        </div>
                        <p className="text-xs text-emerald-800 font-medium mt-0.5 truncate">
                          ऑर्डर पक्का / ग्राहक ने रेट्स फाइनल किए
                        </p>
                      </div>
                    </div>
                    <div className="w-7 h-7 rounded-full bg-emerald-200/80 text-emerald-800 flex items-center justify-center shrink-0">
                      <Check className="w-4 h-4 stroke-[3]" />
                    </div>
                  </button>

                  {/* 2. INTERESTED / QUOTE SENT */}
                  <button
                    type="button"
                    onClick={() => submitOutcome('INTERESTED', 'Customer interested. Quoted rates.')}
                    disabled={submittingOutcome}
                    className="w-full text-left p-3 rounded-xl border border-blue-200 bg-blue-50/60 hover:bg-blue-100/70 transition-colors flex items-center justify-between gap-3 cursor-pointer group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                        <ThumbsUp className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <span className="font-bold text-xs text-blue-950 block">
                          Interested / Discussion Going On
                        </span>
                        <p className="text-[11px] text-blue-700 font-medium mt-0.5 truncate">
                          बातचीत चल रही है / रेट्स साझा किए
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-blue-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
                  </button>

                  {/* 3. CALLBACK REQUESTED */}
                  <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 space-y-2">
                    <button
                      type="button"
                      onClick={() => submitOutcome('CALLBACK_REQUESTED', `Customer requested callback: ${followUpTime}`)}
                      disabled={submittingOutcome}
                      className="w-full text-left flex items-center justify-between gap-3 cursor-pointer group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-full bg-amber-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                          <CalendarClock className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <span className="font-bold text-xs text-amber-950 block">
                            Call Back Later / Reminder
                          </span>
                          <p className="text-[11px] text-amber-800 font-medium mt-0.5 truncate">
                            ग्राहक व्यस्त है / बाद में कॉल करने को कहा
                          </p>
                        </div>
                      </div>
                      <span className="text-[11px] font-bold text-amber-800 bg-amber-200/80 px-2 py-0.5 rounded-md shrink-0">
                        Schedule
                      </span>
                    </button>

                    {/* Quick callback time selector chips */}
                    <div className="flex items-center gap-1.5 pt-1 border-t border-amber-200/60 flex-wrap">
                      <span className="text-[10px] font-semibold text-amber-800">When:</span>
                      {['Tomorrow 11 AM', 'Tomorrow 3 PM', 'In 2 Days'].map((time) => (
                        <button
                          key={time}
                          type="button"
                          onClick={() => setFollowUpTime(time)}
                          className={`text-[10px] font-semibold px-2 py-1 rounded-md transition-colors cursor-pointer ${
                            followUpTime === time
                              ? 'bg-amber-600 text-white shadow-2xs'
                              : 'bg-white text-amber-900 border border-amber-200 hover:bg-amber-100'
                          }`}
                        >
                          {time}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 4. UNREACHABLE / DID NOT PICK */}
                  <button
                    type="button"
                    onClick={() => submitOutcome('UNREACHABLE', 'Call not picked / phone switched off')}
                    disabled={submittingOutcome}
                    className="w-full text-left p-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 transition-colors flex items-center justify-between gap-3 cursor-pointer group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-slate-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                        <PhoneOff className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <span className="font-bold text-xs text-slate-800 block">
                          Did Not Pick / Unreachable
                        </span>
                        <p className="text-[11px] text-slate-500 font-medium mt-0.5 truncate">
                          फोन नहीं उठाया / स्विच ऑफ / नेटवर्क नहीं
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
                  </button>

                  {/* 5. NOT INTERESTED / LOST */}
                  <button
                    type="button"
                    onClick={() => submitOutcome('NOT_INTERESTED', 'Customer declined / rate too high / bought elsewhere')}
                    disabled={submittingOutcome}
                    className="w-full text-left p-3 rounded-xl border border-rose-200/80 bg-rose-50/40 hover:bg-rose-100/60 transition-colors flex items-center justify-between gap-3 cursor-pointer group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-rose-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                        <XCircle className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <span className="font-bold text-xs text-rose-950 block">
                          Not Interested / Deal Lost
                        </span>
                        <p className="text-[11px] text-rose-700 font-medium mt-0.5 truncate">
                          मना कर दिया / रेट ज़्यादा / काम रुका हुआ
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-rose-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
                  </button>

                </div>
              </div>

              {/* CALL NOTES & QUICK TAGS */}
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Call Notes (कॉल नोट्स - ऐच्छिक)
                  </label>
                  {callNotes && (
                    <button
                      type="button"
                      onClick={() => setCallNotes('')}
                      className="text-[10px] text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>

                <input
                  type="text"
                  placeholder="उदा. ₹53,500/टन का रेट दिया, 15 टन TMT चाहिए..."
                  value={callNotes}
                  onChange={(e) => setCallNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50/80 focus:bg-white focus:outline-none focus:border-slate-800 font-medium text-slate-900 shadow-2xs"
                />

                {/* Quick 1-tap chip tags */}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {[
                    'Best Rate Quoted',
                    'Wants ₹500 Discount',
                    'Needs Sample',
                    'Ready to Purchase',
                    'Site Visit Required',
                  ].map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => {
                        setCallNotes((prev) => (prev ? `${prev}, ${chip}` : chip));
                      }}
                      className="text-[10px] font-medium px-2 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md transition-colors cursor-pointer border border-slate-200/60"
                    >
                      + {chip}
                    </button>
                  ))}
                </div>
              </div>

            </div>

            {/* Submitting Loading Overlay */}
            {submittingOutcome && (
              <div className="p-3 bg-slate-900 text-white text-xs font-semibold flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-white" />
                <span>Saving call outcome to database...</span>
              </div>
            )}

          </div>
        </div>
      )}
    </div>
  );
}
