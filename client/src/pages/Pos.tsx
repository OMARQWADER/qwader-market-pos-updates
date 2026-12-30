import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { trpc } from "@/lib/trpc";
import { Banknote, Barcode, Check, ChevronLeft, CreditCard, Delete, Minus, Plus, ReceiptText, Search, ShoppingCart, Trash2, WalletCards, X, Maximize2, Minimize2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

interface Product { id: number; name: string; imageUrl?: string | null; salePriceFils: number; unit: string; stockQuantity: string | number; creditCategory?: "other" | "cards" | "tobacco"; }
interface CartLine { product: Product; quantity: number; }
type Tier = { productId: number; name: string; unitQuantity: string | number; priceFils: number }; type ActivePromotion = { productId: number; promotion: { type: string; buyQuantity?: string | number | null; getQuantity?: string | number | null } };
const formatJod = (fils: number | string) => `${(Math.round(Number(fils || 0)) / 1000).toLocaleString("ar-JO", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} د.أ`;
const unitLabel: Record<string, string> = { piece: "حبة", pack: "باكيت", carton: "كرتونة", kg: "كغ", gram: "غرام", liter: "لتر", ml: "مل" };
function scannerTone(success: boolean, settings: any) { if (settings?.scannerSound === "false") return; const AudioContextCtor = window.AudioContext || (window as any).webkitAudioContext; if (!AudioContextCtor) return; const context = new AudioContextCtor(); const oscillator = context.createOscillator(); const gain = context.createGain(); oscillator.type = success ? "sine" : "square"; oscillator.frequency.value = success ? 1046 : 220; gain.gain.value = Number(settings?.scannerVolume || 0.7) * 0.12; oscillator.connect(gain); gain.connect(context.destination); oscillator.start(); oscillator.stop(context.currentTime + (success ? 0.12 : 0.22)); }

export default function Pos() {
  const [query, setQuery] = useState("");
  const [carts, setCarts] = useState<CartLine[][]>([[], []]); const [activeCustomer, setActiveCustomer] = useState(0); const cart = carts[activeCustomer]; const setCart = (update: React.SetStateAction<CartLine[]>) => setCarts(current => { const next = typeof update === "function" ? update(current[activeCustomer]) : update; const copy = [...current]; copy[activeCustomer] = next; return copy; });
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [payment, setPayment] = useState<"cash" | "cliq" | "card" | "credit">("cash"); const [customerId, setCustomerId] = useState("");
  const [paid, setPaid] = useState(""); const [receiptId, setReceiptId] = useState<number | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(() => Boolean(document.fullscreenElement));
  const utils = trpc.useUtils();
  const barcodeRef = useRef<HTMLInputElement>(null); const paidRef = useRef<HTMLInputElement>(null);
  const searchResults = trpc.products.search.useQuery({ query, limit: 10 }, { enabled: query.trim().length > 0, staleTime: 5000 });
  const storeSettings = trpc.settings.get.useQuery();
  const activePricing = trpc.advanced.activePricing.useQuery();
  const receipt = trpc.sales.receipt.useQuery({ id: receiptId || 0 }, { enabled: !!receiptId });
  const customers = trpc.people.list.useQuery({ kind: "customer", search: "" }, { enabled: payment === "credit" });
  const checkout = trpc.pos.checkout.useMutation({ onSuccess: result => { localStorage.setItem("qwader:lastSaleId", String(result.saleId)); if (storeSettings.data?.cashDrawer !== "false" && window.desktopPrint?.openCashDrawer) window.desktopPrint.openCashDrawer({ printerName: storeSettings.data?.printerName }).then(drawer => { if (!drawer.ok) toast.error("تعذر فتح درج النقود تلقائيًا", { description: "تأكد من اختيار الطابعة ودعمها لأمر درج النقود." }); }); toast.success(`تمت عملية البيع · ${result.invoiceNumber}`); if (storeSettings.data?.printReceipt !== "false") setReceiptId(result.saleId); utils.dashboard.summary.invalidate(); utils.dashboard.recentSales.invalidate(); utils.products.search.invalidate(); utils.products.list.invalidate(); utils.products.reorder.invalidate(); utils.products.slowMoving.invalidate(); setCart([]); setPaymentOpen(false); setPaid(""); setCustomerId(""); setQuery(""); setTimeout(() => barcodeRef.current?.focus(), 50); }, onError: error => toast.error(error.message) });
  const priceFor = (line: CartLine) => { const tiers = ((activePricing.data?.tiers || []) as Tier[]).filter(tier => tier.productId === line.product.id && Number(tier.unitQuantity) <= line.quantity).sort((a, b) => Number(b.unitQuantity) - Number(a.unitQuantity)); const tier = tiers[0]; return { unitFils: tier ? Math.round(Number(tier.priceFils) / Number(tier.unitQuantity)) : Number(line.product.salePriceFils), label: tier ? `${tier.name} · ${tier.unitQuantity}` : unitLabel[line.product.unit] || line.product.unit }; };
  const promotionFor = (line: CartLine) => { const row = ((activePricing.data?.promotions || []) as ActivePromotion[]).find(item => item.productId === line.product.id && item.promotion.type === "buy_get"); if (!row) return 0; const buy = Number(row.promotion.buyQuantity || 0); const get = Number(row.promotion.getQuantity || 0); return buy > 0 && get > 0 ? Math.floor(line.quantity / (buy + get)) * get * priceFor(line).unitFils : 0; };
  const subtotal = useMemo(() => cart.reduce((total, line) => total + Math.max(0, Math.round(priceFor(line).unitFils * line.quantity) - promotionFor(line)), 0), [cart, activePricing.data]);
  const taxRate = Number(storeSettings.data?.taxRate || 0); const taxFils = Math.round(subtotal * taxRate / 100); const grandTotal = subtotal + taxFils;
  const registerTotals = useMemo(() => { const result = { other: 0, cards: 0, tobacco: 0 }; for (const line of cart) { const register = line.product.creditCategory || "other"; result[register] += Math.max(0, Math.round(priceFor(line).unitFils * line.quantity - promotionFor(line))); } return result; }, [cart, activePricing.data]);
  const paidFils = Math.round(Number(paid || 0) * 1000);
  const change = Math.max(0, paidFils - grandTotal);
  useEffect(() => {
    if (!receipt.data) return; const v: any = storeSettings.data || {};
    const html = `<html dir="rtl"><head><title>${receipt.data.sale.invoiceNumber}</title><style>body{font-family:Tahoma,Arial;width:${v.paperWidth || "80"}mm;margin:auto;padding:10px}h1,h2{text-align:center;margin:4px}p{font-size:11px}table{width:100%;font-size:11px}td,th{padding:4px;border-bottom:1px dashed #aaa;text-align:right}</style></head><body><h1>${v.storeName || "بقالة قويدر"}</h1><h2>${v.englishStoreName || "Qwader Market"}</h2><p>${v.receiptHeader || "فاتورة مبيعات"}</p><p>فاتورة: ${receipt.data.sale.invoiceNumber}</p><table><tbody>${receipt.data.items.map((item: any) => `<tr><td>${item.productName}</td><td>${item.item.quantity}</td><td>${formatJod(Number(item.item.lineTotalFils))}</td></tr>`).join("")}</tbody></table><p><strong>الإجمالي: ${formatJod(Number(receipt.data.sale.totalFils))}</strong></p><p style="text-align:center">${v.receiptFooter || "شكرًا لزيارتكم"}</p></body></html>`;
    (async () => { const direct = window.desktopPrint && await window.desktopPrint.printReceipt({ html, printerName: v.printerName, paperWidth: v.paperWidth, copies: Number(v.printCopies || 1) }); if (!direct || !direct.ok) { const w = window.open("", "_blank", "width=420,height=700"); if (w) { w.document.write(html.replace("</body>", "<script>window.onload=()=>window.print()</script></body>")); w.document.close(); } } setReceiptId(null); })();
  }, [receipt.data]);

  useEffect(() => { paidRef.current?.focus(); }, []);
  useEffect(() => { const onFullscreen = () => setIsFullscreen(Boolean(document.fullscreenElement)); document.addEventListener("fullscreenchange", onFullscreen); return () => document.removeEventListener("fullscreenchange", onFullscreen); }, []);
  async function toggleFullscreen() { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); paidRef.current?.focus(); }

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      const code = event.code;
      if (key === "f1" || code === "f1") { event.preventDefault(); barcodeRef.current?.focus(); }
      if (key === "f2" || code === "f2") { event.preventDefault(); setCart([]); setPaymentOpen(false); setPaid(""); setCustomerId(""); setQuery(""); barcodeRef.current?.focus(); }
      if ((key === "f4" || code === "f4") && cart.length) { event.preventDefault(); setPaymentOpen(true); setTimeout(() => paidRef.current?.focus(), 0); }
      if (key === "escape") setPaymentOpen(false);
      if (key === "enter" && cart.length && !paymentOpen && document.activeElement !== barcodeRef.current && !["INPUT", "SELECT", "TEXTAREA"].includes((document.activeElement as HTMLElement | null)?.tagName || "")) { event.preventDefault(); submitSale(); }
    };
    const newSale = () => { setCart([]); setPaymentOpen(false); setPaid(""); setCustomerId(""); setQuery(""); setTimeout(() => barcodeRef.current?.focus(), 0); };
    const onExternalBarcode = async (event: Event) => {
      const code = String((event as CustomEvent<string>).detail || "").trim();
      if (!code) return;
      setQuery(code);
      window.setTimeout(async () => { const result = await searchResults.refetch(); const first = result.data?.find(row => row.barcode === code)?.product || result.data?.[0]?.product; if (!first) { scannerTone(false, storeSettings.data); toast.error("الباركود غير موجود", { description: "أضف المنتج أولًا من شاشة المنتجات." }); barcodeRef.current?.focus(); return; } scannerTone(true, storeSettings.data); addToCart(first as Product); setQuery(""); barcodeRef.current?.focus(); toast.success(`أضيف إلى الفاتورة: ${first.name}`); }, 80);
    };
    window.addEventListener("keydown", handler);
    window.addEventListener("pos:barcode", onExternalBarcode);
    window.addEventListener("pos:new-sale", newSale);
    return () => { window.removeEventListener("keydown", handler); window.removeEventListener("pos:new-sale", newSale); window.removeEventListener("pos:barcode", onExternalBarcode); };
  }, [cart.length, paymentOpen, paidFils, grandTotal, payment, customerId]);

  async function handleScan(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter" || !query.trim()) return;
    event.preventDefault();
    const result = await searchResults.refetch();
    const first = result.data?.[0]?.product as Product | undefined;
    if (!first) { scannerTone(false, storeSettings.data); toast.error("المنتج غير موجود", { description: "تحقق من الباركود أو أضف المنتج من شاشة المنتجات." }); return; }
    scannerTone(true, storeSettings.data);
    addToCart(first);
    setQuery("");
    setTimeout(() => barcodeRef.current?.focus(), 0);
  }
  function addToCart(product: Product) { setCart(current => { const found = current.find(line => line.product.id === product.id); if (found) return current.map(line => line.product.id === product.id ? { ...line, quantity: line.quantity + 1 } : line); return [...current, { product, quantity: 1 }]; }); }
  function changeQuantity(id: number, delta: number) { setCart(current => current.map(line => line.product.id === id ? { ...line, quantity: Math.max(0, line.quantity + delta) } : line).filter(line => line.quantity > 0)); }
  function keypadPress(value: string) { if (value === "clear") return setPaid(""); if (value === "back") return setPaid(current => current.slice(0, -1)); if (value === "." && paid.includes(".")) return; setPaid(current => current + value); paidRef.current?.focus(); }
  function submitSale() { if (!cart.length) return; if (payment === "cash" && paidFils < grandTotal) { toast.error("المبلغ المدفوع أقل من الإجمالي"); return; } if (payment === "credit" && !customerId) { toast.error("اختر العميل للبيع الآجل"); return; } checkout.mutate({ items: cart.map(line => ({ productId: line.product.id, quantity: line.quantity })), paymentMethod: payment, paidFils: payment === "cash" ? paidFils : grandTotal, customerId: customerId ? Number(customerId) : undefined }); }

  return <AppShell title="نقطة البيع" eyebrow="الكاشير / عملية جديدة">
    <div className="customer-tabs" aria-label="فواتير الزبائن المفتوحة">{[0, 1].map(index => <button key={index} className={activeCustomer === index ? "selected" : ""} onClick={() => { setActiveCustomer(index); setPayment("cash"); setPaid(""); setQuery(""); }}>{index === 0 ? "زبون 1" : "زبون 2"}<span>{carts[index].length ? `${carts[index].length} أصناف` : "فاتورة فاضية"}</span></button>)}</div><div className="pos-toolbar"><div className="pos-mode"><span className="status-dot" /> وضع الكاشير النشط <span className="shortcut-hint"><kbd>F1</kbd> تركيز الباركود <kbd>F4</kbd> الدفع</span></div><div className="pos-toolbar-actions"><Button variant="outline" size="sm" onClick={toggleFullscreen}>{isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />} {isFullscreen ? "تصغير الشاشة" : "ملء الشاشة"}</Button><Button variant="outline" size="sm" onClick={() => { setCart([]); barcodeRef.current?.focus(); }}><Delete size={15} /> فاتورة جديدة</Button></div></div>
    <div className="pos-layout">
      <Card className="panel scan-panel"><CardContent className="panel-content"><div className="scan-head"><div><p className="eyebrow">إضافة المنتجات</p><h3>امسح الباركود أو ابحث بالاسم</h3></div><div className="scan-indicator"><span className="pulse-dot" /> جاهز للمسح</div></div><div className="scan-input-wrap"><Barcode size={23} /><Input ref={barcodeRef} value={query} onChange={event => setQuery(event.target.value)} onKeyDown={handleScan} placeholder="مرر الباركود هنا…" autoComplete="off" /><kbd>Enter</kbd></div><p className="helper-text"><Search size={14} /> يدعم قارئ الباركود كلوحة مفاتيح، الإدخال اليدوي والبحث باسم المنتج.</p>{query && <div className="autocomplete-list">{searchResults.isFetching ? <div className="autocomplete-empty">جاري البحث…</div> : searchResults.data?.length ? searchResults.data.slice(0, 7).map(result => <button key={result.product.id} onClick={() => { addToCart(result.product as Product); setQuery(""); barcodeRef.current?.focus(); }}><span>{result.product.name}</span><strong>{formatJod(Number(result.product.salePriceFils))}</strong></button>) : <div className="autocomplete-empty">لا توجد نتائج</div>}</div>}
        <div className="cart-heading"><span>الفاتورة الحالية <BadgeCount count={cart.length} /></span><span className="muted">{cart.reduce((sum, line) => sum + line.quantity, 0)} وحدة</span></div>
        {cart.length ? <div className="cart-list">{cart.map(line => <div className="cart-line" key={line.product.id}><div className="product-thumb">{line.product.imageUrl ? <img src={line.product.imageUrl} alt="" /> : <ShoppingCart size={19} />}</div><div className="line-info"><strong>{line.product.name}</strong><span>{formatJod(priceFor(line).unitFils)} / {priceFor(line).label}{promotionFor(line) > 0 && <small className="positive"> · عرض خصم {formatJod(promotionFor(line))}</small>}</span></div><div className="qty-control"><button onClick={() => changeQuantity(line.product.id, -1)} aria-label="نقص الكمية"><Minus size={14} /></button><strong>{line.quantity}</strong><button onClick={() => changeQuantity(line.product.id, 1)} aria-label="زد الكمية"><Plus size={14} /></button></div><strong className="line-total">{formatJod(Math.max(0, priceFor(line).unitFils * line.quantity - promotionFor(line)))}</strong><button className="remove-line" onClick={() => setCart(current => current.filter(item => item.product.id !== line.product.id))} aria-label="حذف المنتج"><Trash2 size={16} /></button></div>)}</div> : <div className="empty-cart"><div className="empty-cart-art"><Barcode size={28} /></div><strong>الفاتورة جاهزة</strong><p>ابدأ بتمرير أول منتج وسيظهر هنا مباشرة.</p><span><kbd>Enter</kbd> لإضافة المنتج</span></div>}
      </CardContent></Card>
      <Card className="panel checkout-panel"><CardContent className="panel-content"><div className="checkout-title"><ReceiptText size={19} /><h3>ملخص الفاتورة</h3></div><div className="register-sale-split"><div><span>كاش المواد الغذائية</span><strong>{formatJod(registerTotals.other)}</strong></div><div><span>البطاقات</span><strong>{formatJod(registerTotals.cards)}</strong></div><div><span>الدخان</span><strong>{formatJod(registerTotals.tobacco)}</strong></div></div><div className="summary-rows"><div><span>عدد المنتجات</span><strong>{cart.reduce((sum, line) => sum + line.quantity, 0)}</strong></div><div><span>المجموع الفرعي</span><strong>{formatJod(subtotal)}</strong></div>{taxRate > 0 && <div><span>الضريبة ({taxRate}%)</span><strong>{formatJod(taxFils)}</strong></div>}<div className="total-row"><span>الإجمالي</span><strong>{formatJod(grandTotal)}</strong></div></div><div className="payment-methods"><Label>طريقة الدفع</Label><div className="payment-grid"><PaymentButton active={payment === "cash"} onClick={() => setPayment("cash")} icon={<Banknote />} label="نقدي" /><PaymentButton active={payment === "cliq"} onClick={() => setPayment("cliq")} icon={<WalletCards />} label="CliQ" /><PaymentButton active={payment === "card"} onClick={() => setPayment("card")} icon={<CreditCard />} label="بطاقة" /><PaymentButton active={payment === "credit"} onClick={() => setPayment("credit")} icon={<WalletCards />} label="ذمة" /></div></div>{payment === "credit" && <div className="field"><Label>العميل</Label><select value={customerId} onChange={event => setCustomerId(event.target.value)}><option value="">اختر العميل</option>{customers.data?.map(customer => <option key={customer.id} value={customer.id}>{customer.name} · {formatJod(customer.balanceFils)}</option>)}</select></div>}{payment === "cash" && <div className="cash-input"><Label htmlFor="paid">المبلغ المدفوع</Label><div className="jod-input"><Input id="paid" ref={paidRef} inputMode="decimal" value={paid} onChange={event => setPaid(event.target.value)} placeholder="0.000" /><span>د.أ</span></div><div className="change-row"><span>الباقي</span><strong className={change > 0 ? "positive" : ""}>{formatJod(change)}</strong></div></div>}{payment === "cash" && <div className="touch-keypad" aria-label="لوحة أرقام المبلغ"><div className="keypad-quick"><button onClick={() => setPaid(String((grandTotal / 1000).toFixed(3)))}>المجموع</button><button onClick={() => setPaid(String((Math.ceil(grandTotal / 5000) * 5).toFixed(3)))}>تقريب 5</button><button onClick={() => setPaid("")}>مسح</button></div><div className="keypad-grid">{["7","8","9","4","5","6","1","2","3",".","0","back"].map(key => <button key={key} onClick={() => keypadPress(key)}>{key === "back" ? "⌫" : key}</button>)}</div></div>}<Button className="pay-button" disabled={!cart.length || checkout.isPending} onClick={() => payment === "cash" ? submitSale() : setPaymentOpen(true)}>{checkout.isPending ? "جاري الحفظ…" : payment === "cash" ? <><Check size={18} /> إتمام البيع <kbd>Enter</kbd></> : <><WalletCards size={18} /> متابعة الدفع</>}</Button><p className="secure-note"><span className="status-dot" /> يتم تحديث المخزون وتسجيل التكلفة والربح تلقائيًا</p></CardContent></Card>
    </div>
    {paymentOpen && <div className="modal-backdrop" onClick={() => setPaymentOpen(false)}><div className="payment-modal" onClick={event => event.stopPropagation()}><button className="modal-close" onClick={() => setPaymentOpen(false)}><X size={18} /></button><div className="modal-icon"><WalletCards size={22} /></div><p className="eyebrow">تأكيد العملية</p><h2>إتمام بيع بقيمة {formatJod(grandTotal)}</h2><p className="muted">سيتم خصم الكميات وتسجيل الفاتورة والضريبة فور التأكيد.</p><div className="modal-actions"><Button variant="outline" onClick={() => setPaymentOpen(false)}>رجوع</Button><Button onClick={submitSale} disabled={checkout.isPending}><Check size={17} /> تأكيد البيع</Button></div></div></div>}
  </AppShell>;
}

function BadgeCount({ count }: { count: number }) { return <span className="count-badge">{count}</span>; }
function PaymentButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) { return <button className={`payment-option ${active ? "selected" : ""}`} onClick={onClick}>{icon}<span>{label}</span>{active && <Check size={13} />}</button>; }
