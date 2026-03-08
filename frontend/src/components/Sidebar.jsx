import { NavLink } from "react-router-dom";

const links = [
  { label: "Dashboard", to: "/dashboard" },
  { label: "API Endpoints", to: "/api-endpoints" },
  { label: "Test Cases", to: "/test-cases" },
  { label: "Execution Results", to: "/execution-results" },
  { label: "Postman Tool", to: "/postman-tool" },
  { label: "Bulk Testing", to: "/bulk-testing" },
];

function Sidebar() {
  return (
    <aside className="w-64 h-screen sticky top-0 bg-slate-900 text-slate-100 p-6 flex-shrink-0 overflow-y-auto">
      <div className="mb-8">
        <h1 className="text-xl font-bold tracking-wide">API Testing Platform</h1>
      </div>

      <nav className="space-y-2">
        {links.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            className={({ isActive }) =>
              `block rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                isActive ? "bg-brand-600 text-white" : "text-slate-300 hover:bg-slate-800"
              }`
            }
          >
            {link.label}
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}

export default Sidebar;
