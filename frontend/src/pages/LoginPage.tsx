import React, { useState } from 'react';
import { useAppContext } from '../hooks/useAppContext';
import { useNavigate } from 'react-router-dom';
import { authLogin, authRegister } from '../lib/api';
import { setAuthUser } from '../lib/auth';
import { MessageSquare, Mail, Lock, User, Eye, EyeOff, ArrowRight, Loader2, Zap, Shield, Users } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { cn } from '../lib/utils';

export function LoginPage() {
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { setCurrentUserId } = useAppContext();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) return;
    setError('');
    setLoading(true);

    try {
      if (tab === 'login') {
        const result = await authLogin({ email: email.trim(), password });
        setAuthUser(result.user);
        setCurrentUserId(result.user.id);
      } else {
        if (password.length < 6) {
          setError('Password must be at least 6 characters');
          setLoading(false);
          return;
        }
        const result = await authRegister({
          email: email.trim(),
          password,
          name: name.trim() || undefined,
        });
        setAuthUser(result.user);
        setCurrentUserId(result.user.id);
      }
      navigate('/chat');
    } catch (err: unknown) {
      setError((err as { message?: string })?.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const switchTab = (newTab: 'login' | 'register') => {
    setTab(newTab);
    setError('');
  };

  const features = [
    { icon: Zap, label: 'Real-time', desc: 'Instant messaging' },
    { icon: Shield, label: 'Encrypted', desc: 'End-to-end security' },
    { icon: Users, label: 'Teams', desc: 'Group workspaces' },
  ];

  return (
    <div className="flex min-h-screen bg-background">
      {/* ── Left branding panel ─────────────────────────────── */}
      <div className="hidden lg:flex w-[480px] xl:w-[540px] flex-col items-center justify-center p-12 bg-primary relative overflow-hidden">
        {/* Decorative blobs */}
        <div className="absolute -top-32 -left-32 w-96 h-96 rounded-full bg-white/5 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-32 -right-32 w-[500px] h-[500px] rounded-full bg-white/5 blur-3xl pointer-events-none" />

        <div className="relative z-10 text-center">
          {/* Logo */}
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-white/15 backdrop-blur-sm mb-8 ring-1 ring-white/20">
            <MessageSquare className="w-10 h-10 text-white" strokeWidth={1.75} />
          </div>

          {/* Headline */}
          <h1 className="text-4xl font-bold text-white mb-3 tracking-tight">
            Connect Instantly
          </h1>
          <p className="text-lg text-white/70 leading-relaxed max-w-xs mx-auto">
            Fast, secure messaging for you and your team.
          </p>

          {/* Feature pills */}
          <div className="mt-12 grid grid-cols-3 gap-3">
            {features.map(({ icon: Icon, label, desc }) => (
              <div key={label} className="flex flex-col items-center gap-2 p-4 rounded-xl bg-white/10 backdrop-blur-sm ring-1 ring-white/10">
                <Icon className="w-5 h-5 text-white" strokeWidth={1.75} />
                <span className="text-sm font-semibold text-white">{label}</span>
                <span className="text-xs text-white/60">{desc}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Right auth panel ──────────────────────────────────── */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-[420px]">
          {/* Mobile logo */}
          <div className="lg:hidden flex items-center justify-center gap-3 mb-8">
            <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center">
              <MessageSquare className="w-5 h-5 text-primary-foreground" />
            </div>
            <span className="text-xl font-bold">ChatApp</span>
          </div>

          <Tabs value={tab} onValueChange={(v) => switchTab(v as 'login' | 'register')}>
            <Card className="shadow-xl border-border/50">
              <CardHeader className="pb-4">
                <TabsList className="grid w-full grid-cols-2 mb-2">
                  <TabsTrigger value="login">Sign In</TabsTrigger>
                  <TabsTrigger value="register">Create Account</TabsTrigger>
                </TabsList>
                <CardTitle className="text-xl pt-2">
                  {tab === 'login' ? 'Welcome back' : 'Get started'}
                </CardTitle>
                <CardDescription>
                  {tab === 'login'
                    ? 'Enter your credentials to access your chats'
                    : 'Create a free account in seconds'}
                </CardDescription>
              </CardHeader>

              <CardContent>
                {/* Error banner */}
                {error && (
                  <div className="mb-4 px-4 py-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-sm">
                    {error}
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  <TabsContent value="register" className="mt-0 space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="name">Display Name</Label>
                      <div className="relative">
                        <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <Input
                          id="name"
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Your name"
                          className="pl-9"
                        />
                      </div>
                    </div>
                  </TabsContent>

                  <div className="space-y-1.5">
                    <Label htmlFor="email">Email</Label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input
                        id="email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        required
                        autoComplete="email"
                        className="pl-9"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="password">Password</Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input
                        id="password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={tab === 'register' ? 'Min. 6 characters' : 'Enter password'}
                        required
                        minLength={tab === 'register' ? 6 : undefined}
                        autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                        className="pl-9 pr-9"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                        tabIndex={-1}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword
                          ? <EyeOff className="w-4 h-4" />
                          : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <Button
                    type="submit"
                    className={cn('w-full gap-2', loading && 'opacity-80')}
                    disabled={loading || !email.trim() || !password.trim()}
                    size="lg"
                  >
                    {loading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        {tab === 'login' ? 'Sign In' : 'Create Account'}
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </Button>
                </form>

                <p className="mt-6 text-center text-xs text-muted-foreground">
                  By continuing, you agree to our{' '}
                  <span className="underline cursor-pointer hover:text-foreground">Terms</span>
                  {' '}and{' '}
                  <span className="underline cursor-pointer hover:text-foreground">Privacy Policy</span>
                </p>
              </CardContent>
            </Card>
          </Tabs>
        </div>
      </div>
    </div>
  );
}
