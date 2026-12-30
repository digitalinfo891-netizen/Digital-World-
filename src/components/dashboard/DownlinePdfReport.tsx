"use client";

import PrintPdfButton from "./PrintPdfButton";

export type DownlinePdfMember = {
  id: string;
  username: string | null;
  name: string;
  phoneE164: string | null;
  createdAt: string;
  level: number;
  positionSide: "LEFT" | "RIGHT" | "UNKNOWN";
  isActive: boolean;
  sponsorId: string;
  sponsorName: string;
};

export default function DownlinePdfReport({ members, ownerName }: { members: DownlinePdfMember[]; ownerName: string }) {
  const sortedMembers = [...members].sort((a, b) => a.level - b.level || a.positionSide.localeCompare(b.positionSide) || a.name.localeCompare(b.name));
  return (
    <div className="mt-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
        <div>
          <h3 className="font-bold text-slate-900 dark:text-white">Binary Downline PDF</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">Levels 1–11 · Left and Right teams · {members.length} members</p>
        </div>
        <PrintPdfButton label="Download Downline PDF" />
      </div>
      <section className="print-only">
        <h1 className="mb-2 text-xl font-bold">Binary Downline Member Report</h1>
        <p className="mb-1 text-sm">Account: {ownerName}</p>
        <p className="mb-4 text-sm">Levels: 1–11 | Teams: Left and Right | Total Members: {members.length}</p>
        <table>
          <thead><tr><th>Level</th><th>Team Position</th><th>User ID</th><th>Username</th><th>Full Name</th><th>Mobile</th><th>Joined Date</th><th>Membership</th><th>Referral Sponsor ID</th><th>Referral Sponsor Name</th></tr></thead>
          <tbody>
            {sortedMembers.map((member) => (
              <tr key={member.id}>
                <td>{member.level}</td><td>{member.positionSide}</td><td>{member.id}</td><td>{member.username || "-"}</td><td>{member.name}</td><td>{member.phoneE164 || "-"}</td><td>{new Date(member.createdAt).toLocaleDateString("en-IN")}</td><td>{member.isActive ? "Active" : "Inactive"}</td><td>{member.sponsorId}</td><td>{member.sponsorName}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
