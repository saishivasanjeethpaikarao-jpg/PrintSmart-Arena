#!/usr/bin/env python3
"""
Arena Print Desktop — Windows shop software (prototype)
- Polls Arena Print server for orders
- Shop approves in this desktop window (or web dashboard)
- Approved orders auto-download and print to selected/default printer

Windows printing:
  PDF/image -> os.startfile(path, "print") uses default app/printer association.
  For silent selected-printer printing install SumatraPDF and set SUMATRA path;
  then: SumatraPDF.exe -print-to "<printer>" -silent file.pdf
Non-Windows: opens file / uses lp if available (for testing).
"""
import json, os, platform, subprocess, sys, threading, time, urllib.request, pathlib
try:
    import tkinter as tk
    from tkinter import ttk, messagebox
except Exception:
    tk = None

SERVER = os.environ.get("ARENA_PRINT_SERVER", "http://localhost:4180")
SUMATRA = os.environ.get("SUMATRA_PDF", r"C:\Program Files\SumatraPDF\SumatraPDF.exe")
DOWNLOADS = pathlib.Path.home() / "ArenaPrintOrders"; DOWNLOADS.mkdir(exist_ok=True)
printed = set()

def api(path, method="GET"):
    req = urllib.request.Request(SERVER + path, method=method)
    with urllib.request.urlopen(req, timeout=10) as r:
        return json.loads(r.read().decode())

def download(order):
    dest = DOWNLOADS / order["saved"]
    urllib.request.urlretrieve(f"{SERVER}/files/{order['saved']}?dl=1", dest)
    return dest

def print_file(path, printer="", copies=1):
    for _ in range(max(1, int(copies))):
        if platform.system() == "Windows":
            if printer and pathlib.Path(SUMATRA).exists() and str(path).lower().endswith(".pdf"):
                subprocess.run([SUMATRA, "-print-to", printer, "-silent", str(path)], check=False)
            else:
                os.startfile(str(path), "print")  # default printer/app
        elif platform.system() == "Darwin":
            subprocess.run(["lp"] + (["-d", printer] if printer else []) + [str(path)], check=False)
        else:
            subprocess.run(["lp"] + (["-d", printer] if printer else []) + [str(path)], check=False)

def poll_and_autoprint(printer="", log=print):
    orders = api("/api/orders")
    for o in orders:
        if o["status"] == "Approved" and o["id"] not in printed:
            f = download(o); log(f"Printing {o['id']} {o['file']} x{o['copies']}")
            print_file(f, printer, o["copies"]); printed.add(o["id"])
            api(f"/api/orders/{o['id']}/done", "POST")
    return orders

class App:
    def __init__(self, root):
        self.root = root; root.title("Arena Print — Shop Software"); root.geometry("900x600")
        tk.Label(root, text="▲ arena print — Shop Software", font=("Segoe UI", 22, "bold")).pack(pady=12)
        tk.Label(root, text=f"Server: {SERVER}   Customer QR page: {SERVER}/?shop=demo").pack()
        row = tk.Frame(root); row.pack(pady=8)
        tk.Label(row, text="Printer name (blank = default):").pack(side="left")
        self.printer = tk.Entry(row, width=34); self.printer.pack(side="left", padx=6)
        self.auto = tk.BooleanVar(value=True)
        tk.Checkbutton(row, text="Auto-print approved", variable=self.auto).pack(side="left")
        cols = ("id","customer","file","copies","pages","type","price","status")
        self.tree = ttk.Treeview(root, columns=cols, show="headings", height=14)
        for c in cols: self.tree.heading(c, text=c.title()); self.tree.column(c, width=105)
        self.tree.pack(fill="both", expand=True, padx=12)
        btns = tk.Frame(root); btns.pack(pady=10)
        for label, fn in [("Refresh", self.refresh), ("Approve", lambda: self.act("approve")),
                          ("Reject", lambda: self.act("reject")), ("Print Selected", self.print_sel), ("Done", lambda: self.act("done"))]:
            tk.Button(btns, text=label, command=fn, padx=14, pady=8).pack(side="left", padx=5)
        self.status = tk.Label(root, text="Ready"); self.status.pack(pady=6)
        self.orders = []; self.refresh(); self.loop()
    def refresh(self):
        try:
            self.orders = api("/api/orders")
            for i in self.tree.get_children(): self.tree.delete(i)
            for o in self.orders:
                self.tree.insert("", "end", iid=o["id"], values=(o["id"],o["customer"],o["file"],o["copies"],o["pages"],o["colour"],f"Rs{o['price']}",o["status"]))
            self.status.config(text=f"{len(self.orders)} orders · updated {time.strftime('%H:%M:%S')}")
        except Exception as e:
            self.status.config(text=f"Server not reachable: {e}")
    def selected(self):
        s = self.tree.selection(); return next((o for o in self.orders if o["id"]==s[0]), None) if s else None
    def act(self, a):
        o = self.selected()
        if o: api(f"/api/orders/{o['id']}/{a}", "POST"); self.refresh()
    def print_sel(self):
        o = self.selected()
        if o: print_file(download(o), self.printer.get().strip(), o["copies"])
    def loop(self):
        if self.auto.get():
            threading.Thread(target=lambda: self._auto(), daemon=True).start()
        self.root.after(5000, self.loop)
    def _auto(self):
        try: poll_and_autoprint(self.printer.get().strip(), lambda m: self.status.config(text=m)); self.root.after(0, self.refresh)
        except Exception: pass

if __name__ == "__main__":
    if "--test" in sys.argv:
        print("desktop module ok", platform.system(), SERVER); raise SystemExit(0)
    if tk is None:
        print("Tkinter missing. On Windows use python.org installer with Tcl/Tk."); raise SystemExit(1)
    root = tk.Tk(); App(root); root.mainloop()
