import Sidebar from "../components/Sidebar";

function AppLayout({ children }) {
  return (
    <div className="h-screen flex overflow-hidden">
      <Sidebar />
      <main className="flex-1 h-screen overflow-y-auto p-6 md:p-8">{children}</main>
    </div>
  );
}

export default AppLayout;
