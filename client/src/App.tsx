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
import { ExpectedWallet, Wallet } from "@/pages/Wallet";
import Scenarios from "@/pages/Scenarios";

function LedgerRoutes({ scenario = false }: { scenario?: boolean }) {
  return (
    <Switch>
      <Route path="/" component={scenario ? Wallet : IncomeDashboard} />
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
      <LedgerRoutes scenario />
    </ScenarioContext.Provider>
  );
}

function Router() {
  return (
    <Switch>
      <Route path="/scenarios" component={Scenarios} />
      <Route path="/scenarios/:scenarioId" nest>
        {({ scenarioId }) => <ScenarioWorkspace key={scenarioId} id={scenarioId} />}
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
        <DateFilters>
          <Router />
        </DateFilters>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
