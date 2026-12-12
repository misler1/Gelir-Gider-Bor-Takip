import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { DateFilters } from "@/components/DateFilters";
import { Layout } from "@/components/Layout";
import { ScenarioContext, scenariosPath, type Scenario } from "@/lib/scenario";
import NotFound from "@/pages/not-found";

// Pages
import IncomeDashboard from "@/pages/IncomeDashboard";
import AddIncome from "@/pages/AddIncome";
import ExpenseDashboard from "@/pages/ExpenseDashboard";
import AddExpense from "@/pages/AddExpense";
import BanksDashboard from "@/pages/BanksDashboard";
import AddBank from "@/pages/AddBank";
import BankPlan from "@/pages/BankPlan";
import CreditCards, { CreditCardDetail } from "@/pages/CreditCards";
import { ExpectedWallet, Wallet } from "@/pages/Wallet";
import Scenarios from "@/pages/Scenarios";
import Home from "@/pages/Home";
import More from "@/pages/More";
import { AccessProvider } from "@/lib/access";
import { LoginGate, ScenarioGate } from "@/components/AccessGate";

function LedgerRoutes() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/more" component={More} />
      <Route path="/wallet" component={Wallet} />
      <Route path="/wallet/expected" component={ExpectedWallet} />
      
      {/* Income Routes */}
      <Route path="/income" component={IncomeDashboard} />
      <Route path="/income/add" component={AddIncome} />
      
      {/* Expense Routes */}
      <Route path="/expenses" component={ExpenseDashboard} />
      <Route path="/expenses/add" component={AddExpense} />
      
      {/* Bank Routes */}
      <Route path="/banks" component={BanksDashboard} />
      <Route path="/banks/add" component={AddBank} />
      <Route path="/banks/:id/plan" component={BankPlan} />
      <Route path="/credit-cards" component={CreditCards} />
      <Route path="/credit-cards/:id" component={CreditCardDetail} />
      
      {/* Fallback */}
      <Route component={NotFound} />
    </Switch>
  );
}

function ScenarioWorkspace({ id }: { id: string }) {
  const scenario = useQuery<Scenario>({ queryKey: [`${scenariosPath}/${id}`] });
  if (scenario.isPending) return <Layout><p role="status">Senaryo yükleniyor…</p></Layout>;
  if (scenario.isError) return <Layout><p role="alert">Senaryo açılamadı.</p></Layout>;
  return (
    <ScenarioContext.Provider value={scenario.data}>
      <LedgerRoutes />
    </ScenarioContext.Provider>
  );
}

function Router() {
  return (
    <Switch>
      <Route path="/scenarios"><ScenarioGate><Scenarios /></ScenarioGate></Route>
      <Route path="/scenarios/:scenarioId" nest>
        {({ scenarioId }) => <ScenarioGate><ScenarioWorkspace key={scenarioId} id={scenarioId} /></ScenarioGate>}
      </Route>
      <Route><LedgerRoutes /></Route>
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <AccessProvider>
          <LoginGate>
            <DateFilters>
              <Router />
            </DateFilters>
          </LoginGate>
        </AccessProvider>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
