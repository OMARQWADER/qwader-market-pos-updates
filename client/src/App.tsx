import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "./pages/Home";
import NotFound from "./pages/NotFound";
import People from "./pages/People";
import Pos from "./pages/Pos";
import Products from "./pages/Products";
import Reports from "./pages/Reports";
import Returns from "./pages/Returns";
import Sales from "./pages/Sales";
import Settings from "./pages/Settings";
import Warehouse from "./pages/Warehouse";
import Purchases from "./pages/Purchases";
import Debts from "./pages/Debts";
import AdvancedCatalog from "./pages/AdvancedCatalog";

function Router() {
  return <Switch>
    <Route path="/" component={Home} />
    <Route path="/pos" component={Pos} />
    <Route path="/products" component={Products} />
    <Route path="/warehouse" component={Warehouse} />
    <Route path="/purchases" component={Purchases} />
    <Route path="/sales" component={Sales} />
    <Route path="/reports" component={Reports} />
    <Route path="/returns" component={Returns} />
    <Route path="/people" component={People} />
    <Route path="/debts" component={Debts} />
    <Route path="/advanced" component={AdvancedCatalog} />
    <Route path="/settings" component={Settings} />
    <Route path="/404" component={NotFound} />
    <Route component={NotFound} />
  </Switch>;
}

export default function App() { return <ErrorBoundary><ThemeProvider defaultTheme="light"><TooltipProvider><Toaster position="top-center" /><Router /></TooltipProvider></ThemeProvider></ErrorBoundary>; }
