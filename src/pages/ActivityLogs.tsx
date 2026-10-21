import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Search, Loader2, X } from "lucide-react";
import api from "@/lib/api";

const formatDate = (dateString: string) => {
  const d = new Date(dateString);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, "0");
  const seconds = String(d.getSeconds()).padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12;
  hours = hours ? hours : 12;
  const hh = String(hours).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:${minutes}:${seconds} ${ampm}`;
};

const formatLogName = (logName?: string) => {
  if (!logName) return "";
  const lastPart = logName.split("\\").pop() || "";
  const cleanName = lastPart.replace(/_/g, " ");
  return cleanName.charAt(0).toUpperCase() + cleanName.slice(1);
};

const eventStyles: Record<string, string> = {
  created: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
  updated: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
  deleted: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
};

export default function ActivityLogs() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [causerId, setCauserId] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [users, setUsers] = useState<any[]>([]);

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);

  useEffect(() => {
    fetchUsers();
  }, []);

  useEffect(() => {
    fetchLogs();
  }, [currentPage, perPage]);

  const fetchUsers = async () => {
    try {
      const res = await api.get("/users", { params: { per_page: 100 } });
      const dataPayload = res.data?.data;
      if (dataPayload && Array.isArray(dataPayload.data)) {
        setUsers(dataPayload.data);
      } else if (Array.isArray(dataPayload)) {
        setUsers(dataPayload);
      }
    } catch (err) {
      console.error("Failed to fetch users", err);
    }
  };

  const fetchLogs = async (filters?: { search?: string; causer_id?: string; date_from?: string; date_to?: string; page?: number }) => {
    try {
      setLoading(true);

      const searchVal = filters && filters.search !== undefined ? filters.search : search;
      const causerVal = filters && filters.causer_id !== undefined ? filters.causer_id : causerId;
      const dateFromVal = filters && filters.date_from !== undefined ? filters.date_from : dateFrom;
      const dateToVal = filters && filters.date_to !== undefined ? filters.date_to : dateTo;
      const pageVal = filters && filters.page !== undefined ? filters.page : currentPage;

      const params: any = {
        page: pageVal,
        per_page: perPage,
      };

      if (searchVal) params.search = searchVal;
      if (causerVal) params.causer_id = causerVal;
      if (dateFromVal) params.date_from = dateFromVal;
      if (dateToVal) params.date_to = dateToVal;

      const res = await api.get("/activity-logs", { params });
      const dataPayload = res.data?.data;
      if (dataPayload && Array.isArray(dataPayload.data)) {
        setLogs(dataPayload.data);
        setTotalPages(dataPayload.last_page || 1);
        setTotalRecords(dataPayload.total || 0);
      } else {
        setLogs(dataPayload || []);
        setTotalPages(1);
        setTotalRecords((dataPayload || []).length);
      }
    } catch (err) {
      console.error("Failed to fetch logs", err);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setCurrentPage(1);
    fetchLogs({ search, causer_id: causerId, date_from: dateFrom, date_to: dateTo, page: 1 });
  };

  const handleClearSearch = () => {
    setSearch("");
    setCauserId("");
    setDateFrom("");
    setDateTo("");
    setCurrentPage(1);
    fetchLogs({ search: "", causer_id: "", date_from: "", date_to: "", page: 1 });
  };

  const getPageNumbers = () => {
    const pages: (number | string)[] = [];
    for (let i = 1; i <= totalPages; i++) {
      if (i === 1 || i === totalPages || (i >= currentPage - 1 && i <= currentPage + 1)) {
        pages.push(i);
      } else if (i === currentPage - 2 || i === currentPage + 2) {
        pages.push("...");
      }
    }
    return pages.filter((p, index, arr) => arr.indexOf(p) === index);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Activity Logs</h1>
          <p className="text-sm text-muted-foreground">View system activity and audit trails.</p>
        </div>
      </div>

      <Card className="p-0 shadow-[var(--shadow-soft)] overflow-hidden">
        <div className="p-4 border-b border-border bg-muted/20">
          <form onSubmit={handleSearch} className="flex flex-wrap items-end gap-4">
            <div className="space-y-1.5 flex-1 min-w-[200px]">
              <Label htmlFor="filter-search" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Search description or modal type
              </Label>
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  id="filter-search"
                  placeholder="Search logs..."
                  className="pl-9"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5 min-w-[180px]">
              <Label htmlFor="filter-causer" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                User
              </Label>
              <select
                id="filter-causer"
                value={causerId}
                onChange={(e) => setCauserId(e.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <option value="">All Users</option>
                {users.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.name} ({user.id})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5 min-w-[150px]">
              <Label htmlFor="filter-date-from" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Date From
              </Label>
              <Input
                id="filter-date-from"
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
              />
            </div>

            <div className="space-y-1.5 min-w-[150px]">
              <Label htmlFor="filter-date-to" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Date To
              </Label>
              <Input
                id="filter-date-to"
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
              />
            </div>

            <div className="flex items-center gap-2">
              <Button type="submit" className="shadow-[var(--shadow-elegant)]">
                <Search className="mr-1.5 h-4 w-4" /> Search
              </Button>
              {(search || causerId || dateFrom || dateTo) && (
                <Button type="button" variant="destructive" onClick={handleClearSearch}>
                  <X className="mr-1.5 h-4 w-4" /> Clear
                </Button>
              )}
            </div>
          </form>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-muted/50 text-muted-foreground">
              <tr>
                <th className="px-6 py-3 font-medium">#</th>
                <th className="px-6 py-3 font-medium">USER</th>
                <th className="px-6 py-3 font-medium">DESCRIPTION</th>
                <th className="px-6 py-3 font-medium">MODEL TYPE</th>
                <th className="px-6 py-3 font-medium">EVENT</th>
                <th className="px-6 py-3 font-medium">SUBJECT</th>
                <th className="px-6 py-3 font-medium">CHANGES</th>
                <th className="px-6 py-3 font-medium">DATE</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center">
                    <Loader2 className="h-6 w-6 animate-spin text-primary mx-auto" />
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-8 text-center text-muted-foreground">
                    No activity logs found.
                  </td>
                </tr>
              ) : (
                logs.map((log, index) => (
                  <tr key={log.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-6 py-4 text-muted-foreground align-top">
                      {(currentPage - 1) * perPage + index + 1}
                    </td>
                    <td className="px-6 py-4 align-top">
                      {log.causer ? (
                        <span>
                          {log.causer.name || 'User'}
                          {log.causer_id && ` (${log.causer_id})`}
                        </span>
                      ) : (
                        log.causer_id ? log.causer_id : "System"
                      )}
                    </td>
                    <td className="px-6 py-4 align-top">
                      {log.description ? log.description.charAt(0).toUpperCase() + log.description.slice(1) : ""}
                    </td>
                    <td className="px-6 py-4 align-top">
                      {formatLogName(log.log_name)}
                    </td>
                    <td className="px-6 py-4 align-top">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                        eventStyles[log.event] || "bg-secondary text-secondary-foreground"
                      } uppercase`}>
                        {log.event ? log.event.toUpperCase() : "-"}
                      </span>
                    </td>
                    <td className="px-6 py-4 align-top">
                      {log.subject ? (
                        <span>
                          {log.subject.name || log.subject.title || log.subject_type?.split('\\').pop() || 'Subject'}
                          {log.subject_id && ` (${log.subject_id})`}
                        </span>
                      ) : (
                        log.subject_id ? log.subject_id : "-"
                      )}
                    </td>
                    <td className="px-6 py-4 align-top">
                      {log.attribute_changes && Object.keys(log.attribute_changes).length > 0 ? (
                        <div className="max-h-32 overflow-auto bg-muted/50 p-2 rounded text-xs max-w-sm">
                          <pre>
                            {JSON.stringify(
                              log.attribute_changes,
                              (key, value) => (key === "password" || key === "password_confirmation" ? "********" : value),
                              2
                            )}
                          </pre>
                        </div>
                      ) : (
                        "-"
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap align-top">
                      {formatDate(log.created_at)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-border bg-muted/10">
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">Rows per page:</span>
            <select
              value={perPage}
              onChange={(e) => {
                setPerPage(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="h-8 rounded-md border border-input bg-background px-2 py-1 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <option value={10}>10</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>

          <div className="flex items-center gap-4">
            <span className="text-sm text-muted-foreground">
              Page {currentPage} of {totalPages || 1} ({totalRecords} total)
            </span>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1 || loading}
              >
                &lt;
              </Button>
              {getPageNumbers().map((p, idx) => (
                p === "..." ? (
                  <span key={`ellipsis-${idx}`} className="px-1 text-muted-foreground">...</span>
                ) : (
                  <Button
                    key={`page-${p}`}
                    variant={currentPage === p ? "default" : "outline"}
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => setCurrentPage(p as number)}
                    disabled={loading || currentPage === p}
                  >
                    {p}
                  </Button>
                )
              ))}
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages || loading}
              >
                &gt;
              </Button>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
