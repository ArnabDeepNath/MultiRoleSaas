"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bus, Link2 } from "lucide-react";
import { SchoolRoute } from "@/components/school/SchoolRoute";
import { SchoolAdminOnly } from "@/components/school/SchoolAdminOnly";
import { SchoolPageHeader } from "@/components/school/SchoolPageHeader";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Spinner } from "@/components/ui/Spinner";
import { useAuth } from "@/lib/auth-context";
import { useSchool } from "@/lib/school-context";
import { getSchoolTransportActivity, getSchoolTransportLinks, getVerifiedTransporterServices, linkSchoolTransport, setSchoolTransportLinkStatus } from "@/lib/services/school-integrations";
import type { DriverAssignment, SchoolTransportLink, Service } from "@/types";
import type { TransportCheckIn } from "@/lib/services/transport";

function TransportManager() {
  const { user } = useAuth();
  const { school } = useSchool();
  const [services, setServices] = useState<Service[]>([]);
  const [links, setLinks] = useState<SchoolTransportLink[]>([]);
  const [assignments, setAssignments] = useState<DriverAssignment[]>([]);
  const [checkIns, setCheckIns] = useState<TransportCheckIn[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = useCallback(async () => {
    if (!school) return;
    setLoading(true);
    try {
      const [serviceData, linkData] = await Promise.all([getVerifiedTransporterServices(), getSchoolTransportLinks(school.id)]);
      const activity = await getSchoolTransportActivity(linkData);
      setServices(serviceData);
      setLinks(linkData);
      setAssignments(activity.assignments);
      setCheckIns(activity.checkIns);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [school]);
  useEffect(() => { queueMicrotask(() => { void load(); }); }, [load]);

  async function run(key: string, action: () => Promise<void>, message: string) {
    setBusy(key);
    setError("");
    try {
      await action();
      setSuccess(message);
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  if (loading) return <Spinner />;
  const activeLinks = links.filter((link) => link.status === "ACTIVE");
  const linkedServiceIds = new Set(activeLinks.map((link) => link.serviceId));

  return (
    <div>
      <SchoolPageHeader title="Transport & providers" description="Connect verified transporter routes and review existing student assignments and pickup/drop events. Live child GPS remains restricted to authorized families and operators." />
      {error && <Alert variant="error" className="mb-4">{error}</Alert>}
      {success && <Alert variant="success" className="mb-4">{success}</Alert>}
      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Connected school routes">
          <div className="space-y-3">
            {links.map((link) => {
              const routeAssignments = assignments.filter((assignment) => assignment.serviceId === link.serviceId);
              return <div key={link.id} className="rounded-xl border p-4">
                <div className="flex flex-wrap items-start justify-between gap-3"><div className="flex gap-3"><div className="rounded-xl bg-[#DC2626]/10 p-2 text-[#DC2626]"><Bus className="h-5 w-5" /></div><div><strong>{link.routeName}</strong><p className="text-xs text-slate-500">{link.providerName} · {routeAssignments.length} assigned students</p></div></div><Badge variant={link.status === "ACTIVE" ? "success" : "slate"}>{link.status}</Badge></div>
                <Button size="sm" variant="outline" className="mt-3" isLoading={busy === link.id} onClick={() => run(link.id, async () => { await setSchoolTransportLinkStatus(link, link.status === "ACTIVE" ? "INACTIVE" : "ACTIVE"); }, "Route connection updated.")}>{link.status === "ACTIVE" ? "Disconnect route" : "Reconnect route"}</Button>
              </div>;
            })}
            {!links.length && <p className="text-sm text-slate-500">No transporter routes connected.</p>}
          </div>
        </Card>
        <Card title="Verified transporters available" description="Connecting a route does not change ownership, bookings, driver assignments, or provider verification.">
          <div className="max-h-[430px] space-y-2 overflow-y-auto">
            {services.map((service) => <div key={service.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 text-sm"><div><strong>{service.route || service.name}</strong><p className="text-xs text-slate-500">{service.providerName} · {service.vehicleType || "School transport"}</p></div>{linkedServiceIds.has(service.id) ? <Badge variant="success">Connected</Badge> : <Button size="sm" variant="outline" isLoading={busy === service.id} onClick={() => run(service.id, async () => { await linkSchoolTransport(school!.id, service, user!.uid); }, "Verified route connected to the school.")}><Link2 className="mr-2 h-4 w-4" /> Connect</Button>}</div>)}
            {!services.length && <p className="text-sm text-slate-500">No verified transporter services are currently available.</p>}
          </div>
        </Card>
      </div>
      <Card title="Recent pickup & drop activity" className="mt-5" description="Operational events only; no live location coordinates are exposed in this school view.">
        <div className="space-y-2">
          {checkIns.map((checkIn) => {
            const assignment = assignments.find((item) => item.studentId === checkIn.studentId);
            return <div key={checkIn.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm"><div><strong>{assignment?.studentName || "Assigned student"}</strong><p className="text-xs text-slate-500">{assignment?.routeName || "School route"} · {new Date(checkIn.timestamp).toLocaleString()}</p></div><Badge variant={checkIn.type === "CHECK_IN" ? "success" : "slate"}>{checkIn.type === "CHECK_IN" ? "Picked up" : "Dropped off"}</Badge></div>;
          })}
          {!checkIns.length && <p className="py-6 text-center text-sm text-slate-500">No pickup or drop events for connected routes.</p>}
        </div>
      </Card>
    </div>
  );
}

export default function SchoolTransportPage() {
  return <SchoolRoute title="Transport & Providers"><SchoolAdminOnly><TransportManager /></SchoolAdminOnly></SchoolRoute>;
}
