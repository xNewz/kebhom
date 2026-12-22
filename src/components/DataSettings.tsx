"use client";
import { useState } from "react";
import {
  collection,
  doc,
  getDocsFromServer,
  getDocFromServer,
  query,
  where,
  waitForPendingWrites,
} from "firebase/firestore";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { db } from "@/lib/firebase";
import { groups, validateBackup, type Backup } from "@/lib/backup";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";

export function DataSettings({ close }: { close: () => void }) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<Backup>();
  const [offline, setOffline] = useState(
    () => localStorage.getItem("offlineCache") === "enabled",
  );

  async function save() {
    if (!user || busy) return;
    setBusy(true);
    try {
      if (!navigator.onLine) throw Error();
      await waitForPendingWrites(db);
      const rows = await Promise.all(
        groups.map(async (name) => {
          const data = await getDocsFromServer(
            query(collection(db, name), where("userId", "==", user.uid)),
          );
          return [name, data.docs.map((d) => ({ ...d.data(), id: d.id }))];
        }),
      );
      const settings =
        (await getDocFromServer(doc(db, "settings", user.uid))).data() ?? null;
      const backup = validateBackup(
        {
          ...Object.fromEntries(rows),
          owner: user.uid,
          version: 1,
          settings,
          exportedAt: new Date().toISOString(),
        },
        user.uid,
      );
      const link = document.createElement("a");
      link.download = "Kebhom-" + backup.exportedAt.slice(0, 10) + ".json";
      link.href = URL.createObjectURL(
        new Blob([JSON.stringify(backup)], { type: "application/json" }),
      );
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch {
      toast.error("สำรองไม่ได้ กรุณาตรวจการเชื่อมต่อและรูปแบบข้อมูล");
    } finally {
      setBusy(false);
    }
  }

  async function restore() {
    if (!file || !user || busy) return;
    setBusy(true);
    let count = 0;
    try {
      for (const name of groups) {
        for (let i = 0; i < file[name].length; i += 100) {
          const batch = {
            ...file,
            accounts: [],
            transactions: [],
            debts: [],
            goals: [],
            subscriptions: [],
            [name]: file[name].slice(i, i + 100),
            settings: null,
          };
          count += await send(batch);
        }
      }
      if (file.settings)
        count += await send({
          ...file,
          accounts: [],
          transactions: [],
          debts: [],
          goals: [],
          subscriptions: [],
        });
      setFile(undefined);
      toast.success("กู้คืนข้อมูลที่ขาด " + count + " รายการ");
    } catch {
      toast.error("กู้คืนสำเร็จ " + count + " รายการก่อนหยุด ลองซ้ำได้โดยไม่เขียนทับ");
    } finally {
      setBusy(false);
    }

    async function send(batch: unknown) {
      const res = await fetch("/api/restore", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + (await user?.getIdToken()),
        },
        body: JSON.stringify(batch),
      });
      if (!res.ok) throw Error();
      return Number((await res.json()).restored);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <DialogContent className="max-h-[85dvh] overflow-auto">
        <DialogHeader>
          <DialogTitle>จัดการข้อมูล</DialogTitle>
        </DialogHeader>
        <p className="text-sm">
          ไฟล์ JSON มีข้อมูลการเงินส่วนตัวที่ไม่ได้เข้ารหัส เก็บไว้ในที่ปลอดภัย ไม่รวมการตั้งค่า LINE
          และรหัสเชื่อมต่อ
        </p>
        <Button disabled={busy} onClick={save}>
          ดาวน์โหลดข้อมูลสำรอง
        </Button>
        <label className="text-sm">
          เลือกไฟล์สำหรับกู้คืน
          <input
            className="mt-2 block w-full"
            type="file"
            accept=".json"
            disabled={busy}
            onChange={async (e) => {
              const selected = e.target.files?.[0];
              setFile(undefined);
              if (!selected || !user) return;
              try {
                setFile(
                  validateBackup(JSON.parse(await selected.text()), user.uid),
                );
              } catch {
                toast.error("ไฟล์ไม่ถูกต้องหรือเป็นของบัญชีอื่น");
              }
            }}
          />
        </label>
        {file && (
          <>
            <p className="text-sm">
              {file.accounts.length} บัญชี · {file.transactions.length} รายการ ·
              กู้คืนเฉพาะข้อมูลที่หายไป รายจ่ายประจำที่นำเข้าจะหยุดไว้ก่อน
            </p>
            <Button disabled={busy} onClick={restore}>
              ยืนยันกู้คืนโดยไม่เขียนทับ
            </Button>
          </>
        )}
        <p className="border-t pt-4 text-sm">
          โหมดออฟไลน์ช่วยให้เพิ่มรายการในหน้าที่เปิดอยู่ได้เมื่อเน็ตหลุด ใช้เฉพาะเครื่องส่วนตัว
          ข้อมูลอาจยังอยู่ในเบราว์เซอร์หลังออกจากระบบหรือปิดโหมดนี้
        </p>
        <Button
          disabled={busy}
          variant="outline"
          onClick={async () => {
            if (!navigator.onLine)
              return toast.error("โปรดเชื่อมต่อเพื่อซิงก์ก่อนเปลี่ยนโหมด");
            setBusy(true);
            try {
              await waitForPendingWrites(db);
              localStorage.setItem(
                "offlineCache",
                offline ? "disabled" : "enabled",
              );
              setOffline(!offline);
              location.reload();
            } catch {
              setBusy(false);
              toast.error("เปลี่ยนโหมดไม่ได้");
            }
          }}
        >
          {offline ? "ปิด" : "เปิด"}โหมดออฟไลน์และโหลดใหม่
        </Button>
      </DialogContent>
    </Dialog>
  );
}
