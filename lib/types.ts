export type Task = {
  id: string; vendor_id: string | null; title: string; notes: string; location: string;
  planned_min: number; start_min: number; duration_min: number; done_at: string | null;
};
export type Vendor = { id: string; name: string; role: string; phone: string; token: string };
export type Activity = { id: string; at: string; text: string };
export type EventInfo = {
  id: string; name: string; date: string; timezone: string; venue: string;
  published: boolean; created_via: string;
};
export type FullEvent = EventInfo & { vendors: Vendor[]; tasks: Task[]; activity: Activity[] };
export type VendorView = {
  event: Omit<EventInfo, "created_via">; vendor: { name: string; role: string }; tasks: Task[];
};
