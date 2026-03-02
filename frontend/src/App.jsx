import { Navigate, Route, Routes } from "react-router-dom";

import AppLayout from "./layouts/AppLayout";
import DashboardPage from "./pages/DashboardPage";
import APIEndpointsPage from "./pages/APIEndpointsPage";
import TestCasesPage from "./pages/TestCasesPage";
import ExecutionResultsPage from "./pages/ExecutionResultsPage";
import PostmanToolPage from "./pages/PostmanToolPage";
import BulkTestingPage from "./pages/BulkTestingPage";

function App() {
  return (
    <AppLayout>
      <Routes>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/api-endpoints" element={<APIEndpointsPage />} />
        <Route path="/test-cases" element={<TestCasesPage />} />
        <Route path="/execution-results" element={<ExecutionResultsPage />} />
        <Route path="/postman-tool" element={<PostmanToolPage />} />
        <Route path="/bulk-testing" element={<BulkTestingPage />} />
      </Routes>
    </AppLayout>
  );
}

export default App;