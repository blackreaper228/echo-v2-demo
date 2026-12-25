'use client';

import { useState } from 'react';
import { Radio } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { CallRoom } from './room';

export default function Home() {
  const [name, setName] = useState('Коля');
  const [inRoom, setInRoom] = useState(true);

  if (inRoom) {
    return <CallRoom name={name.trim() || 'Гость'} onLeave={() => setInRoom(false)} />;
  }

  return (
    <main className="echo-call grid min-h-screen place-items-center p-4">
      <Card className="w-full max-w-sm border-zinc-800 bg-zinc-950/90 text-zinc-100 backdrop-blur-md">
        <CardHeader className="space-y-2">
          <div className="flex items-center gap-2.5 text-sm font-bold">
            <span className="echo-call-logo grid size-7 place-items-center rounded-lg">
              <Radio className="size-[18px]" />
            </span>
            Echo v2 · Демо
          </div>
          <CardTitle className="text-xl text-white">Вернуться в комнату</CardTitle>
          <CardDescription className="text-zinc-400">
            Интерактивная фронтенд-демонстрация без бэкенда: стрим 1080p 60fps, клипы, саундпад и маски голоса.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              setInRoom(true);
            }}
          >
            <div className="grid gap-1.5">
              <Label htmlFor="demo-name" className="text-zinc-300">Имя в комнате</Label>
              <Input
                id="demo-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Коля"
                maxLength={24}
                className="border-zinc-800 bg-zinc-900 text-white placeholder:text-zinc-500"
              />
            </div>
            <Button type="submit" className="w-full bg-zinc-100 text-zinc-950 hover:bg-zinc-200">
              Войти в комнату
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
