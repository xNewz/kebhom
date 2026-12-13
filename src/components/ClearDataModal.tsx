import React, { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { db } from "@/lib/firebase";
import {
  collection,
  query,
  where,
  getDocs,
  writeBatch,
  doc,
  deleteDoc,
  type DocumentReference,
} from "firebase/firestore";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { AlertTriangle, Trash2 } from "lucide-react";

interface ClearDataModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const USER_COLLECTIONS = [
  "transactions",
  "accounts",
  "debts",
  "goals",
  "subscriptions",
] as const;

const BATCH_LIMIT = 450;

export const ClearDataModal: React.FC<ClearDataModalProps> = ({ isOpen, onClose }) => {
  const { user } = useAuth();
  const [confirmText, setConfirmText] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setConfirmText("");
    }
  }, [isOpen]);

  const isConfirmed = confirmText === "DELETE";

  const handleClearAll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isConfirmed || loading) return;

    setLoading(true);
    try {
      const refsToDelete: DocumentReference[] = [];

      for (const colName of USER_COLLECTIONS) {
        const q = query(collection(db, colName), where("userId", "==", user.uid));
        const snapshot = await getDocs(q);
        snapshot.forEach((docSnap) => {
          refsToDelete.push(docSnap.ref);
        });
      }

      for (let i = 0; i < refsToDelete.length; i += BATCH_LIMIT) {
        const batch = writeBatch(db);
        const chunk = refsToDelete.slice(i, i + BATCH_LIMIT);
        chunk.forEach((ref) => batch.delete(ref));
        await batch.commit();
      }

      await deleteDoc(doc(db, "settings", user.uid));

      try {
        localStorage.removeItem("lend_reminders_dismissed");
      } catch {
        // ignore storage errors
      }

      toast.success("ล้างข้อมูลทั้งหมดเรียบร้อยแล้ว");
      onClose();
    } catch (error) {
      console.error("Error clearing all user data:", error);
      toast.error("ไม่สามารถล้างข้อมูลทั้งหมดได้ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !loading && onClose()}>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="w-5 h-5" />
            <span>ล้างข้อมูลทั้งหมด</span>
          </DialogTitle>
          <DialogDescription>
            การดำเนินการนี้ไม่สามารถย้อนกลับได้ ข้อมูลทั้งหมดของคุณจะถูกลบอย่างถาวร
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleClearAll} className="space-y-4 pt-2">
          <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs sm:text-sm text-foreground space-y-1.5">
            <p className="font-medium text-destructive">ข้อมูลที่จะถูกลบถาวร:</p>
            <ul className="list-disc list-inside space-y-0.5 text-muted-foreground">
              <li>รายการรายรับ-รายจ่าย และโอนเงินทั้งหมด</li>
              <li>บัญชีเงินสดและธนาคารทั้งหมด</li>
              <li>รายการหนี้สินทั้งหมด</li>
              <li>เป้าหมายการออมทั้งหมด</li>
              <li>รายจ่ายประจำ (Subscriptions) ทั้งหมด</li>
              <li>การตั้งค่างบประมาณและการแจ้งเตือน</li>
            </ul>
          </div>

          <div className="space-y-2">
            <Label htmlFor="confirm-delete-input">
              พิมพ์ <span className="font-mono font-bold text-destructive">DELETE</span> เพื่อยืนยันการลบ
            </Label>
            <Input
              id="confirm-delete-input"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="DELETE"
              autoComplete="off"
              disabled={loading}
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={loading}>
              ยกเลิก
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={!isConfirmed || loading}
              className="gap-1.5"
            >
              <Trash2 className="w-4 h-4" />
              {loading ? "กำลังลบข้อมูล..." : "ลบข้อมูลทั้งหมด"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
