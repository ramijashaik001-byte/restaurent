import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Home, RotateCcw } from 'lucide-react';

export function NotFoundPage() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="text-center space-y-6">
        <h1 className="text-9xl font-bold text-muted-foreground/50">404</h1>
        <div className="space-y-2">
          <h2 className="text-3xl font-bold tracking-tight">Page not found</h2>
          <p className="text-muted-foreground">
            Sorry, we couldn't find the page you're looking for. It might have been moved or doesn't exist.
          </p>
        </div>
        <div className="flex items-center justify-center gap-4">
          <Button asChild>
            <Link to="/dashboard">
              <Home className="mr-2 h-4 w-4" />
              Go to Dashboard
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to="/">
              <RotateCcw className="mr-2 h-4 w-4" />
              Refresh
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}