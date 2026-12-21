import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export function WidgetSetup({ close }: { close: () => void }) {
  const { user } = useAuth();
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!link) return;
    const timer = setTimeout(() => setLink(""), 300000);
    return () => clearTimeout(timer);
  }, [link]);

  async function manage(action: "issue" | "revoke") {
    setBusy(true);
    setLink("");
    try {
      if (location.protocol !== "https:" && action === "issue") {
        toast.error("กรุณาเปิดเว็บผ่าน HTTPS เพื่อจับคู่");
        return;
      }
      const response = await fetch("/api/widget?action=" + action, {
        method: "POST", headers: { Authorization: "Bearer " + await user?.getIdToken() },
      });
      if (!response.ok) {
        const { error } = await response.json().catch(() => ({}));
        if (response.status === 401) toast.error("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่");
        else if (response.status === 403) toast.error("บัญชีนี้ไม่มีสิทธิ์จัดการวิดเจ็ต");
        else if (error === "widget_init") toast.error("เริ่ม Firebase Admin ไม่สำเร็จ กรุณาตรวจการตั้งค่าเซิร์ฟเวอร์");
        else if (error === "widget_auth") toast.error("เซิร์ฟเวอร์ตรวจสอบบัญชีไม่ได้ กรุณาตรวจ Firebase Auth");
        else if (error === "widget_firestore") toast.error("เชื่อมต่อฐานข้อมูลวิดเจ็ตไม่สำเร็จ กรุณาตรวจ Firestore");
        else throw new Error();
        return;
      }
      if (action === "issue") setLink(location.origin + "#" + (await response.json()).code);
      else toast.success("ยกเลิกสิทธิ์แล้ว ยอดเดิมอาจยังแสดงจนกว่าจะรีเฟรช");
    } catch {
      toast.error("จัดการวิดเจ็ตไม่สำเร็จ กรุณาลองอีกครั้ง");
    } finally {
      setBusy(false);
    }
  }

  return <Dialog open onOpenChange={open => { if (!open) close(); }}>
    <DialogContent>
      <DialogHeader><DialogTitle>วิดเจ็ตหน้าจอหลัก</DialogTitle></DialogHeader>
      <p>ติดตั้งแอป Kebhom Widget บน iPhone หรือ Android แล้ววางรหัสในแอป จากนั้นเพิ่มวิดเจ็ตที่หน้าจอหลัก</p>
      <p className="text-sm text-muted-foreground">รหัสใช้ครั้งเดียวภายใน 5 นาที ห้ามส่งต่อ อุปกรณ์อ่านยอดคงเหลือได้ 30 วัน แม้ออกจากระบบเว็บหรือซ่อนยอดบนเว็บแล้ว</p>
      {link ? <Button onClick={async () => {
        try {
          await navigator.clipboard.writeText(link);
          toast.success("คัดลอกรหัสแล้ว");
        } catch { toast.error("ไม่สามารถคัดลอกรหัสได้"); }
      }}>คัดลอกรหัสจับคู่</Button> :
        <Button disabled={busy} onClick={() => manage("issue")}>สร้างรหัสจับคู่</Button>}
      <Button disabled={busy} variant="outline" onClick={() => manage("revoke")}>ยกเลิกสิทธิ์ทุกอุปกรณ์</Button>
    </DialogContent>
  </Dialog>;
}
