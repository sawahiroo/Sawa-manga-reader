using Nefarius.ViGEm.Client;
using Nefarius.ViGEm.Client.Targets.DualShock4;

using var client = new ViGEmClient();
var controller = client.CreateDualShock4Controller();
controller.AutoSubmitReport = false;
controller.Connect();
try
{
    Console.WriteLine("ready");
    while (Console.ReadLine() is { } line)
    {
        var buttons = line.Split(',', StringSplitOptions.RemoveEmptyEntries);
        controller.SetButtonState(DualShock4Button.Cross, buttons.Contains("0"));
        controller.SetButtonState(DualShock4Button.ShoulderLeft, buttons.Contains("4"));
        controller.SetButtonState(DualShock4Button.ShoulderRight, buttons.Contains("5"));
        controller.SetButtonState(DualShock4Button.Options, buttons.Contains("9"));
        controller.SetDPadDirection(buttons.FirstOrDefault(b => b is "12" or "13" or "14" or "15") switch
        {
            "12" => DualShock4DPadDirection.North,
            "13" => DualShock4DPadDirection.South,
            "14" => DualShock4DPadDirection.West,
            "15" => DualShock4DPadDirection.East,
            _ => DualShock4DPadDirection.None
        });
        controller.SubmitReport();
        Console.WriteLine("ok");
    }
}
finally
{
    controller.Disconnect();
}
