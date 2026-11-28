import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthProvider';
import Routes from './routes';

function App() {
  return (
    <BrowserRouter>
      {/* o AuthProvider envolve as rotas pra elas saberem quem está logado */}
      <AuthProvider>
        <Routes />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App; 